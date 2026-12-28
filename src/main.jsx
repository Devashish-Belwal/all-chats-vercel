import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import archive from './archive.json';
import './style.css';

const timestamp = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
});

function locationState() {
  const [slug, message] = window.location.hash.slice(1).split('/');
  return { thread: archive.find(entry => entry.slug === slug) ?? archive[0], message };
}

function linkType(href) {
  if (/^(https?:|mailto:)/i.test(href)) return 'external';
  if (/^([a-z]:[\\/]|\.{1,2}[\\/]|[\\/][^\\/])/i.test(href)) return 'local';
  return 'plain';
}

function ArchiveLink({ href = '', children, thread }) {
  const [copied, setCopied] = useState(false);
  if (linkType(href) === 'external') {
    return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
  }
  if (linkType(href) !== 'local') return <span>{children}</span>;
  const path = href.startsWith('.') ? `${thread.cwd}\\${href.replace(/^\.\//, '')}` : href;
  return (
    <button className="file-link" title={path} onClick={async () => {
      try {
        await navigator.clipboard.writeText(path);
        setCopied(true);
      } catch {
        window.prompt('Copy this local file path', path);
      }
    }}>{children}<small>{copied ? 'Copied' : 'Copy path'}</small></button>
  );
}

function Message({ entry, thread, selected }) {
  const isUser = entry.role === 'user';
  const label = isUser ? 'You' : entry.phase === 'commentary' ? 'Codex · Update' : 'Codex';
  const reply = entry.body.match(/^<send_user_message_question_reply>\s*([\s\S]*?)\s*<\/send_user_message_question_reply>$/);
  let body = entry.body;
  if (reply) {
    try {
      const answers = JSON.parse(reply[1]);
      body = answers.map(answer => `**${answer.question}**\n\n${answer.answer ?? answer.answers?.join(', ') ?? ''}`).join('\n\n');
    } catch {
      body = entry.body;
    }
  }
  return (
    <article id={entry.id} className={`message ${selected ? "selected" : ""} ${isUser ? 'user' : ''} ${entry.phase === 'commentary' ? 'update' : ''}`}>
      <header className="message-meta">
        <span className="avatar" aria-hidden="true">{isUser ? 'Y' : 'C'}</span>
        <strong>{label}</strong>
        <a href={`#${thread.slug}/${entry.id}`} className="timestamp" aria-label="Link to this message">
          <time dateTime={entry.time}>{timestamp.format(new Date(entry.time))}</time>
        </a>
      </header>
      <div className="message-body">
        <Markdown remarkPlugins={[remarkGfm]} urlTransform={href => href}
          components={{
            a: props => <ArchiveLink {...props} thread={thread} />,
            img: ({ alt }) => <span>{alt || 'Image'}</span>,
            table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>,
          }}>{body}</Markdown>
      </div>
    </article>
  );
}

function Sidebar({ thread, navigate, query, setQuery, results }) {
  return (
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon" aria-hidden="true">↳</span><div><strong>India AI Open</strong><span>Conversation archive</span></div></div>
      <div className="search">
        <label htmlFor="search">Search messages</label>
        <input id="search" type="search" placeholder="Search all conversations" value={query} onChange={event => setQuery(event.target.value)} />
      </div>
      {query.trim() ? (
        <section className="results" aria-label="Search results">
          <p className="nav-label" role="status">{results.length} {results.length === 1 ? 'match' : 'matches'}</p>
          {results.map(({ thread: match, entry, excerpt }) => (
            <a key={`${match.slug}/${entry.id}`} href={`#${match.slug}/${entry.id}`} onClick={navigate}>
              <strong>{match.title}</strong><span>{excerpt}</span>
            </a>
          ))}
        </section>
      ) : (
        <nav aria-label="Conversations">
          {archive.map((item, index) => (
            <React.Fragment key={item.slug}>
              {index < 2 && <p className="nav-label">{index ? 'Side chats' : 'Main chat'}</p>}
              <a href={`#${item.slug}`} onClick={navigate} aria-current={item === thread ? 'page' : undefined} title={item.sourceTitle}>
                <span aria-hidden="true">{index ? '↳' : '●'}</span>{item.title}
              </a>
            </React.Fragment>
          ))}
        </nav>
      )}
      <p className="sidebar-footer">{archive.length} conversations · Read-only archive</p>
    </aside>
  );
}

const themeKey = 'all-chats-theme';

function useTheme() {
  const [choice, setChoice] = useState(() => {
    try {
      const saved = localStorage.getItem(themeKey);
      return saved === 'light' || saved === 'dark' ? saved : null;
    } catch { return null; }
  });
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const theme = choice ?? (systemDark ? 'dark' : 'light');
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemDark(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101b1c' : '#152728');
  }, [theme]);
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setChoice(next);
    try { localStorage.setItem(themeKey, next); } catch { /* Theme remains usable without storage. */ }
  }
  return [theme, toggle];
}

function ThemeToggle() {
  const [theme, toggleTheme] = useTheme();
  return (
    <button type="button" className="theme-toggle" aria-pressed={theme === 'dark'} onClick={toggleTheme}>
      <span aria-hidden="true">{theme === 'dark' ? '☾' : '☼'}</span> Dark mode
    </button>
  );
}

function App() {
  const [{ thread, message }, setLocation] = useState(locationState);
  const [query, setQuery] = useState('');
  const [showUpdates, setShowUpdates] = useState(true);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const onHash = () => setLocation(locationState());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (message) document.getElementById(message)?.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }, [thread, message, showUpdates]);

  const term = query.trim().toLocaleLowerCase();
  const results = term ? archive.flatMap(group => group.messages.flatMap(entry => {
    const position = entry.body.toLocaleLowerCase().indexOf(term);
    if (position === -1) return [];
    const start = Math.max(0, position - 32);
    const end = Math.min(entry.body.length, position + term.length + 85);
    const excerpt = `${start ? '…' : ''}${entry.body.slice(start, end).replace(/\s+/g, ' ')}${end < entry.body.length ? '…' : ''}`;
    return [{ thread: group, entry, excerpt }];
  })) : [];

  return (
    <div className={`layout ${menu ? 'menu-open' : ''}`}>
      <button className="mobile-menu" type="button" aria-expanded={menu} onClick={() => setMenu(!menu)}>Conversations</button>
      <Sidebar thread={thread} navigate={() => setMenu(false)} query={query} setQuery={setQuery} results={results} />
      <main>
        <header className="hero">
          <div className="hero-top">
            <p className="section-name">DELLIVERY NDR RESCUE <span> / </span> {thread === archive[0] ? 'MAIN CHAT' : 'SIDE CHAT'}</p>
            <ThemeToggle />
          </div>
          <h1>{thread.title}</h1>
          <div className="hero-meta">
            <span>{thread.messages.length} messages · Times in IST</span>
            <label><input type="checkbox" checked={showUpdates} onChange={event => setShowUpdates(event.target.checked)} /> Show progress updates</label>
          </div>
        </header>
        <section className="transcript" aria-label="Transcript">
          {thread.messages.filter(entry => showUpdates || entry.phase !== 'commentary' || entry.id === message)
            .map(entry => <Message key={`${thread.slug}/${entry.id}`} entry={entry} thread={thread} selected={entry.id === message} />)}
        </section>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);


