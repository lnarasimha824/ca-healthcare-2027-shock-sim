import { useRef } from 'react';
import rules from '../../data/ca_2027_rules.json';
import { AGENCIES, agencyUrls } from './sourceUrls';

export default function Sources() {
  const dialog = useRef<HTMLDialogElement>(null);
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
                {agencyUrls(host).map((url) => (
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
