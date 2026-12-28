import { useRef } from 'react';
import rules from '../../data/ca_2027_rules.json';

const AGENCIES = [
  { name: 'DIR', host: 'dir.ca.gov' },
  { name: 'DHCS', host: 'dhcs.ca.gov' },
  { name: 'LAO', host: 'lao.ca.gov' },
];

/** Every URL in the rules file, so the list cannot drift from the data. */
function collectUrls(node: unknown, found = new Set<string>()): Set<string> {
  if (typeof node === 'string' && node.startsWith('https://')) found.add(node);
  else if (typeof node === 'object' && node !== null) Object.values(node).forEach((v) => collectUrls(v, found));
  return found;
}

export default function Sources() {
  const dialog = useRef<HTMLDialogElement>(null);
  const urls = [...collectUrls(rules)];
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="underline underline-offset-2 hover:text-slate-900">
        Audited Sources
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="sources-title"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto max-h-[85vh] w-[min(42rem,calc(100vw-2rem))] rounded-lg border border-slate-300 p-0 text-left text-slate-900 backdrop:bg-slate-900/50"
      >
        <div className="p-5">
          <div className="mb-3 flex items-start justify-between gap-4">
            <div>
              <h2 id="sources-title" className="text-lg font-semibold">Audited sources</h2>
              <p className="text-xs text-slate-500">Rules audited {rules.audited_date}</p>
            </div>
            <form method="dialog">
              <button className="rounded border border-slate-300 px-3 py-1 text-sm">Close</button>
            </form>
          </div>
          {AGENCIES.map(({ name, host }) => (
            <section key={name} className="mb-4">
              <h3 className="text-sm font-semibold">{name}</h3>
              <ul className="mt-1 space-y-1 text-xs">
                {urls
                  .filter((url) => new URL(url).hostname.replace(/^www\./, '') === host)
                  .map((url) => (
                    <li key={url}>
                      <a href={url} target="_blank" rel="noreferrer" className="break-all text-blue-800 underline">
                        {url}
                      </a>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
