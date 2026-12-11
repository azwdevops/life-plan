const DEPLOY_CHECKLIST_ITEMS: string[] = [
  "When deploying a new app/service on the server, add its supervisorctl restart command to both the sudoers NOPASSWD line and dispatch.sh.",
];

export function OpsGuardianDeployChecklistContent() {
  return (
    <div className="container mx-auto px-4 py-6 md:px-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 sm:text-3xl">Deploy Checklist</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Things to remember whenever a deploy pipeline or server-side deploy script changes.
        </p>
      </div>

      {DEPLOY_CHECKLIST_ITEMS.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white py-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">No checklist items yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {DEPLOY_CHECKLIST_ITEMS.map((item, index) => (
            <li key={index} className="flex items-start gap-3 p-4">
              <span className="mt-0.5 shrink-0 text-green-600 dark:text-green-400" aria-hidden>
                ✓
              </span>
              <span className="text-sm text-zinc-800 dark:text-zinc-200">{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
