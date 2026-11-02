import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Heart,
  Link2,
  LoaderCircle,
  Plus,
  Quote,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  createMemory,
  createSharedGroup,
  ensureAnonymousSession,
  fetchGroupContents,
  fetchGroups,
  joinSharedGroup,
  supabase,
  toggleReaction,
} from './lib/backend.js';

const STORAGE_KEY = 'lore-demo-v1';
const EMOJIS = ['😂', '🫶', '😭'];
const CATEGORIES = [
  { id: 'frase', label: 'frase célebre', emoji: '“' },
  { id: 'momento', label: 'momento', emoji: '✳' },
  { id: 'confesion', label: 'confesión', emoji: '🤫' },
];

const seedDemo = () => ({
  groups: [{
    id: 'demo-group',
    name: 'los del plan de siempre',
    invite_token: 'demo-invite',
    created_at: new Date().toISOString(),
  }],
  members: [
    { group_id: 'demo-group', user_id: 'demo-you', display_name: 'vos' },
    { group_id: 'demo-group', user_id: 'demo-friend', display_name: 'mili' },
    { group_id: 'demo-group', user_id: 'demo-friend-2', display_name: 'tomi' },
  ],
  memories: [
    { id: 'demo-1', group_id: 'demo-group', content: '“Llego en 5” — hace 47 minutos, desde su casa.', category: 'frase', author_id: 'demo-friend', created_at: '2026-10-28T20:12:00.000Z', reactions: [{ user_id: 'demo-you', emoji: '😂' }, { user_id: 'demo-friend-2', emoji: '😂' }] },
    { id: 'demo-2', group_id: 'demo-group', content: 'Nadie pidió postre. Igual aparecieron tres cucharitas y el volcán de chocolate desapareció en 30 segundos.', category: 'momento', author_id: 'demo-friend-2', created_at: '2026-10-25T18:25:00.000Z', reactions: [{ user_id: 'demo-you', emoji: '🫶' }] },
    { id: 'demo-3', group_id: 'demo-group', content: 'Confieso que dije que conocía el camino y nos hice caminar 40 minutos en la dirección opuesta.', category: 'confesion', author_id: 'demo-you', created_at: '2026-10-21T22:40:00.000Z', reactions: [{ user_id: 'demo-friend', emoji: '😭' }] },
  ],
});

function readDemo() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return seedDemo();

  let demo;
  try {
    demo = JSON.parse(saved);
  } catch {
    throw new Error('No pudimos leer los datos locales de la demo. Borrá los datos de este sitio para volver a empezar.');
  }
  if (!Array.isArray(demo.groups) || !Array.isArray(demo.members) || !Array.isArray(demo.memories)) {
    throw new Error('Los datos locales de la demo no tienen un formato válido. Borrá los datos de este sitio para volver a empezar.');
  }
  return demo;
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatDate(value) {
  const date = new Date(value);
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(date);
}

function App() {
  const demoMode = !supabase;
  const [groups, setGroups] = useState([]);
  const [members, setMembers] = useState([]);
  const [memories, setMemories] = useState([]);
  const [userId, setUserId] = useState(demoMode ? 'demo-you' : null);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [joinToken, setJoinToken] = useState(new URLSearchParams(location.search).get('join') ?? '');
  const [modal, setModal] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const activeGroup = groups.find((group) => group.id === selectedGroupId) ?? groups[0] ?? null;
  const groupMembers = members.filter((member) => !member.group_id || member.group_id === activeGroup?.id);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        if (demoMode) {
          const demo = readDemo();
          if (cancelled) return;
          setGroups(demo.groups);
          setMembers(demo.members);
          setMemories(demo.memories);
          setSelectedGroupId(demo.groups[0]?.id ?? null);
        } else {
          const user = await ensureAnonymousSession();
          const sharedGroups = await fetchGroups();
          if (cancelled) return;
          setUserId(user.id);
          setGroups(sharedGroups);
          const preferredGroup = localStorage.getItem('lore-active-group');
          setSelectedGroupId(sharedGroups.some((group) => group.id === preferredGroup)
            ? preferredGroup
            : sharedGroups[0]?.id ?? null);
        }
      } catch (caughtError) {
        if (!cancelled) setError(caughtError.message || 'No pudimos conectar con el grupo.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    initialize();
    return () => { cancelled = true; };
  }, [demoMode]);

  useEffect(() => {
    if (!activeGroup) return;
    if (demoMode) {
      localStorage.setItem('lore-active-group', activeGroup.id);
      return;
    }

    let cancelled = false;
    async function refreshContents() {
      try {
        const contents = await fetchGroupContents(activeGroup.id);
        if (cancelled) return;
        setMembers(contents.members);
        setMemories(contents.memories);
        localStorage.setItem('lore-active-group', activeGroup.id);
      } catch (caughtError) {
        if (!cancelled) setError(caughtError.message || 'No pudimos cargar los recuerdos.');
      }
    }

    refreshContents();
    const interval = window.setInterval(refreshContents, 12000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [activeGroup?.id, demoMode]);

  useEffect(() => {
    if (!demoMode || !groups.length) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ groups, members, memories }));
  }, [demoMode, groups, members, memories]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(''), 2600);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (!loading && joinToken) setModal('join');
  }, [loading, joinToken]);

  const groupMemories = useMemo(
    () => memories.filter((memory) => memory.group_id === activeGroup?.id)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    [memories, activeGroup?.id],
  );
  const ownName = groupMembers.find((member) => member.user_id === userId)?.display_name ?? 'vos';

  async function handleCreateGroup(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get('groupName').trim();
    const displayName = form.get('displayName').trim();
    if (!name || !displayName) {
      setError('Completá el nombre del grupo y tu nombre antes de continuar.');
      return;
    }
    setBusy(true);
    setError('');

    try {
      if (demoMode) {
        const group = {
          id: makeId(),
          name,
          invite_token: makeId().replaceAll('-', ''),
          created_at: new Date().toISOString(),
        };
        setGroups((current) => [...current, group]);
        setMembers((current) => [...current, { user_id: userId, display_name: displayName, group_id: group.id }]);
        setSelectedGroupId(group.id);
      } else {
        const group = await createSharedGroup(name, displayName);
        const updatedGroups = await fetchGroups();
        setGroups(updatedGroups);
        setMembers([{ user_id: userId, display_name: displayName, group_id: group.id }]);
        setSelectedGroupId(group.id);
      }
      setModal('');
      setNotice('grupo creado ✳');
    } catch (caughtError) {
      setError(caughtError.message || 'No pudimos crear el grupo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinGroup(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const displayName = form.get('displayName').trim();
    if (!displayName) {
      setError('Escribí tu nombre o apodo para entrar al grupo.');
      return;
    }
    setBusy(true);
    setError('');

    try {
      if (demoMode) {
        const group = groups.find((item) => item.invite_token === joinToken);
        if (!group) throw new Error('Este enlace de invitación necesita el modo compartido conectado.');
        setSelectedGroupId(group.id);
        setMembers((current) => [...current.filter((member) => member.user_id !== userId), { user_id: userId, display_name: displayName, group_id: group.id }]);
      } else {
        const groupId = await joinSharedGroup(joinToken, displayName);
        const updatedGroups = await fetchGroups();
        setGroups(updatedGroups);
        setSelectedGroupId(groupId);
      }
      setJoinToken('');
      history.replaceState(null, '', location.pathname);
      setModal('');
      setNotice('ya estás en el grupo ✳');
    } catch (caughtError) {
      setError(caughtError.message || 'No pudimos aceptar la invitación.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMemory(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const content = form.get('content').trim();
    const category = form.get('category');
    if (!content) {
      setError('Escribí algo antes de guardarlo.');
      return;
    }
    if (!activeGroup) return;

    setBusy(true);
    setError('');
    try {
      if (demoMode) {
        setMemories((current) => [{
          id: makeId(),
          group_id: activeGroup.id,
          content,
          category,
          author_id: userId,
          created_at: new Date().toISOString(),
          reactions: [],
        }, ...current]);
      } else {
        await createMemory(activeGroup.id, userId, content, category);
        const contents = await fetchGroupContents(activeGroup.id);
        setMembers(contents.members);
        setMemories(contents.memories);
      }
      setModal('');
      setNotice('guardado para la historia ✳');
    } catch (caughtError) {
      setError(caughtError.message || 'No pudimos guardar ese recuerdo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReaction(memory, emoji) {
    const reactions = memory.reactions ?? [];
    const isActive = reactions.some((reaction) => reaction.user_id === userId && reaction.emoji === emoji);
    setError('');

    if (demoMode) {
      setMemories((current) => current.map((item) => {
        if (item.id !== memory.id) return item;
        return {
          ...item,
          reactions: isActive
            ? item.reactions.filter((reaction) => !(reaction.user_id === userId && reaction.emoji === emoji))
            : [...item.reactions, { user_id: userId, emoji }],
        };
      }));
      return;
    }

    try {
      await toggleReaction(activeGroup.id, memory.id, userId, emoji, isActive);
      const contents = await fetchGroupContents(activeGroup.id);
      setMemories(contents.memories);
    } catch (caughtError) {
      setError(caughtError.message || 'No pudimos guardar la reacción.');
    }
  }

  async function shareGroup() {
    if (!activeGroup) return;
    const inviteUrl = new URL(location.href);
    inviteUrl.search = `?join=${encodeURIComponent(activeGroup.invite_token)}`;

    try {
      await navigator.clipboard.writeText(inviteUrl.toString());
      setNotice(demoMode ? 'enlace de prueba copiado' : 'invitación copiada al portapapeles');
    } catch {
      setError('No pudimos copiar el enlace. Revisá los permisos del navegador.');
    }
  }

  function openJoin() {
    if (!joinToken && !demoMode) {
      setJoinToken(new URLSearchParams(location.search).get('join') ?? '');
    }
    setError('');
    setModal('join');
  }

  if (loading) {
    return <main className="loading-screen"><LoaderCircle className="spin" size={25} /><span>abriendo el archivo...</span></main>;
  }

  if (error && !groups.length) {
    return (
      <main className="setup-screen">
        <Brand />
        <section className="setup-card">
          <div className="eyebrow">ups, algo pasó</div>
          <h1>No pudimos abrir el archivo.</h1>
          <p className="muted">{error}</p>
          <p className="setup-hint">Revisá la configuración de Supabase y que el acceso anónimo esté habilitado.</p>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Brand />
        <div className="topbar-right">
          {groups.length > 0 && (
            <label className="group-switcher">
              <span className="sr-only">Elegir grupo</span>
              <select value={activeGroup?.id ?? ''} onChange={(event) => setSelectedGroupId(event.target.value)}>
                {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
          )}
          {activeGroup && (
            <button className="button button-outline button-small" onClick={shareGroup}>
              <Link2 size={15} /> <span>invitar</span>
            </button>
          )}
          <button className="button button-outline button-small new-group-button" onClick={() => { setError(''); setModal('create'); }}>
            <Plus size={15} /> <span>nuevo</span>
          </button>
          <button className="avatar" title={`Perfil de ${ownName}`} aria-label={`Perfil de ${ownName}`}>
            {ownName.slice(0, 1).toUpperCase()}
          </button>
        </div>
      </header>

      <main className="main-content">
        {demoMode && (
          <div className="demo-banner">
            <Sparkles size={15} />
            <span>estás viendo una demo local</span>
            <a href="#conectar" onClick={(event) => { event.preventDefault(); setModal('setup'); }}>conectar el modo compartido <ArrowUpRight size={13} /></a>
          </div>
        )}

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button aria-label="Cerrar aviso" onClick={() => setError('')}><X size={15} /></button>
          </div>
        )}

        {activeGroup ? (
          <>
            <section className="hero">
              <div className="hero-copy">
                <div className="eyebrow"><span className="eyebrow-dot" /> el archivo no oficial de</div>
                <h1>{activeGroup.name}<span className="title-sparkle">✳</span></h1>
                <p>Las cosas que pasan una vez y se cuentan para siempre.</p>
                <div className="hero-meta">
                  <span><Users size={15} /> {groupMembers.length || 1} {groupMembers.length === 1 ? 'persona' : 'personas'}</span>
                  <span className="meta-divider" />
                  <span>{groupMemories.length} {groupMemories.length === 1 ? 'recuerdo' : 'recuerdos'} guardados</span>
                </div>
              </div>
              <div className="hero-sticker" aria-hidden="true">
                <span>esto</span><strong>sí</strong><span>pasó</span>
                <ArrowDownRight className="sticker-arrow" size={19} />
              </div>
            </section>

            <section className="feed-section">
              <div className="feed-heading">
                <div>
                  <div className="eyebrow">la historia sigue</div>
                  <h2>último lore <span>↓</span></h2>
                </div>
                <button className="button button-primary" onClick={() => { setError(''); setModal('memory'); }}>
                  <Plus size={17} /> sumar al lore
                </button>
              </div>

              {groupMemories.length ? (
                <div className="memory-grid">
                  {groupMemories.map((memory, index) => (
                    <MemoryCard
                      key={memory.id}
                      memory={memory}
                      index={index}
                      members={members}
                      userId={userId}
                      onReaction={handleReaction}
                    />
                  ))}
                </div>
              ) : (
                <div className="empty-feed">
                  <div className="empty-doodle">✳</div>
                  <h3>el primer capítulo está esperando</h3>
                  <p>Una frase, un momento, una confesión. Lo que sea muy ustedes.</p>
                  <button className="button button-outline" onClick={() => setModal('memory')}><Plus size={16} /> guardar el primer lore</button>
                </div>
              )}
            </section>

            <footer className="footer-note">
              <span>hecho para esos grupos que tienen demasiado lore</span>
              <span>privado entre ustedes <Heart size={12} fill="currentColor" /></span>
            </footer>
          </>
        ) : (
          <section className="setup-screen">
            <div className="setup-card">
              <div className="eyebrow"><span className="eyebrow-dot" /> tu grupo, su historia</div>
              <h1>¿Dónde está el lore?</h1>
              <p className="muted">Creá un archivo para tu grupo o entrá con una invitación.</p>
              <div className="setup-actions">
                <button className="button button-primary" onClick={() => setModal('create')}><Plus size={16} /> crear un grupo</button>
                <button className="button button-outline" onClick={openJoin}><Link2 size={16} /> tengo invitación</button>
              </div>
              {demoMode && <p className="setup-hint">Modo demo: tus datos quedan en este dispositivo.</p>}
            </div>
          </section>
        )}
      </main>

      {modal && (
        <Modal onClose={() => setModal('')}>
          {modal === 'memory' && (
            <form className="modal-form" onSubmit={handleCreateMemory}>
              <div className="modal-eyebrow">sumar al archivo <span>✳</span></div>
              <h2>Esto merece quedar.</h2>
              <label className="field-label" htmlFor="memory-content">¿Qué pasó?</label>
              <textarea id="memory-content" name="content" maxLength="800" placeholder="Una frase, un momento, el contexto que nadie más entiende..." required autoFocus />
              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="category-picker" aria-label="Tipo de recuerdo">
                {CATEGORIES.map((category, index) => (
                  <label key={category.id} className={`category-option category-${category.id}`}>
                    <input type="radio" name="category" value={category.id} defaultChecked={index === 0} />
                    <span>{category.emoji}</span>{category.label}
                  </label>
                ))}
              </div>
              <div className="modal-actions">
                <button type="button" className="button button-quiet" onClick={() => setModal('')}>cancelar</button>
                <button type="submit" className="button button-primary" disabled={busy}>{busy && <LoaderCircle className="spin" size={15} />} guardar para siempre <ArrowUpRight size={15} /></button>
              </div>
            </form>
          )}

          {modal === 'create' && (
            <form className="modal-form" onSubmit={handleCreateGroup}>
              <div className="modal-eyebrow">nuevo archivo <span>✳</span></div>
              <h2>¿Cómo se llama el grupo?</h2>
              <label className="field-label" htmlFor="group-name">nombre del grupo</label>
              <input id="group-name" name="groupName" maxLength="50" placeholder="ej. los del plan de siempre" required autoFocus />
              <label className="field-label" htmlFor="create-display-name">¿cómo te dicen?</label>
              <input id="create-display-name" name="displayName" maxLength="30" placeholder="tu nombre o apodo" required />
              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="modal-actions">
                <button type="button" className="button button-quiet" onClick={() => setModal('')}>cancelar</button>
                <button type="submit" className="button button-primary" disabled={busy}>{busy && <LoaderCircle className="spin" size={15} />} crear grupo <ArrowUpRight size={15} /></button>
              </div>
            </form>
          )}

          {modal === 'join' && (
            <form className="modal-form" onSubmit={handleJoinGroup}>
              <div className="modal-eyebrow">una invitación llegó <span>✳</span></div>
              <h2>¿Cómo te dicen?</h2>
              <p className="modal-description">Así vas a aparecer en los recuerdos del grupo.</p>
              <label className="field-label" htmlFor="join-display-name">tu nombre o apodo</label>
              <input id="join-display-name" name="displayName" maxLength="30" placeholder="ej. mili" required autoFocus />
              {error && <p className="form-error" role="alert">{error}</p>}
              {!joinToken && <p className="setup-hint">Abrí el enlace que te compartieron para entrar al grupo.</p>}
              <div className="modal-actions">
                <button type="button" className="button button-quiet" onClick={() => setModal('')}>cancelar</button>
                <button type="submit" className="button button-primary" disabled={busy || !joinToken}>{busy && <LoaderCircle className="spin" size={15} />} entrar al grupo <ArrowUpRight size={15} /></button>
              </div>
            </form>
          )}

          {modal === 'setup' && (
            <div className="modal-form">
              <div className="modal-eyebrow">modo compartido <span>✳</span></div>
              <h2>Conectá el archivo.</h2>
              <p className="modal-description">Para compartir grupos entre dispositivos, creá un proyecto gratuito de Supabase y seguí los pasos del README. La demo de ahora se guarda solo en este navegador.</p>
              <div className="setup-steps">
                <span><b>01</b> Crear proyecto en supabase.com</span>
                <span><b>02</b> Ejecutar <code>supabase/schema.sql</code></span>
                <span><b>03</b> Copiar <code>.env.example</code> a <code>.env.local</code></span>
              </div>
              <div className="modal-actions">
                <button type="button" className="button button-primary" onClick={() => setModal('')}>entendido <Check size={15} /></button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {notice && <div className="toast" role="status"><Check size={15} /> {notice}</div>}
    </div>
  );
}

function Brand() {
  return <a className="brand" href={location.pathname} aria-label="lore inicio"><span className="brand-mark">l</span><span>lore<span className="brand-dot">.</span></span></a>;
}

function MemoryCard({ memory, index, members, userId, onReaction }) {
  const author = memory.author ?? members.find((member) => member.user_id === memory.author_id)?.display_name ?? 'alguien';
  const category = CATEGORIES.find((item) => item.id === memory.category) ?? CATEGORIES[0];
  const reactions = memory.reactions ?? [];

  return (
    <article className={`memory-card memory-card-${index % 3}`}>
      <div className="memory-card-top">
        <span className={`memory-category category-label-${category.id}`}><span>{category.emoji}</span> {category.label}</span>
        <span className="memory-date">{formatDate(memory.created_at)}</span>
      </div>
      {memory.category === 'frase' && <Quote className="quote-mark" size={25} aria-hidden="true" />}
      <p className={`memory-content ${memory.category === 'frase' ? 'is-quote' : ''}`}>{memory.content}</p>
      <div className="memory-card-bottom">
        <span className="memory-author"><span className="author-avatar">{author.slice(0, 1).toUpperCase()}</span> {author}</span>
        <div className="reactions">
          {EMOJIS.map((emoji) => {
            const count = reactions.filter((reaction) => reaction.emoji === emoji).length;
            const active = reactions.some((reaction) => reaction.user_id === userId && reaction.emoji === emoji);
            return (
              <button
                key={emoji}
                className={`reaction ${active ? 'is-active' : ''} ${count ? 'has-count' : ''}`}
                onClick={() => onReaction(memory, emoji)}
                aria-label={`${emoji} ${count ? `${count} reacciones` : 'reaccionar'}`}
                aria-pressed={active}
              >
                <span>{emoji}</span>{count > 0 && <span className="reaction-count">{count}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
}

function Modal({ children, onClose }) {
  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal-card" role="dialog" aria-modal="true">
        <button className="modal-close" onClick={onClose} aria-label="Cerrar"><X size={19} /></button>
        {children}
      </section>
    </div>
  );
}

export default App;
