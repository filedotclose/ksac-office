const icons = {
  review: "M9 5H5v14h14V5h-4M9 3h6v4H9zM8 12h8M8 16h5",
  request: "M13 3H5v18h14V9zM13 3v6h6M8 13h8M8 17h5",
  budget: "M4 19V5M4 19h16M8 15v-3m4 3V8m4 7v-5",
  files: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  directory: "M4 21h16M6 21V7l6-4 6 4v14M10 10h4m-4 4h4m-4 7v-3h4v3",
  write: "M13 5H5v14h14v-8m-9 3 1-4 7-7 3 3-7 7z",
  users: "M14 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM4 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2m1-14a3 3 0 0 1 0 5",
};

interface HubItem {
  id: string;
  label: string;
  icon: keyof typeof icons;
  onSelect: () => void;
}

export interface HubGroup {
  label: string;
  items: HubItem[];
}

export default function HubNavigation({
  active,
  groups,
}: {
  active: string;
  groups: HubGroup[];
}) {
  return (
    <nav aria-label="Office Hub sections" className="min-w-0 lg:sticky lg:top-5">
      <label className="block rounded-xl border border-zinc-200 bg-white p-3 text-sm font-medium lg:hidden">
        Workspace section
        <select
          value={active}
          onChange={(event) => groups.flatMap((group) => group.items).find((item) => item.id === event.target.value)?.onSelect()}
          className="office-field mt-1.5 py-1.5"
        >
          {groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="hidden rounded-xl border border-zinc-200 bg-white p-2.5 lg:block">
        {groups.map((group) => (
          <div key={group.label} className="space-y-1 first:pt-1 [&+div]:mt-3 [&+div]:border-t [&+div]:border-zinc-200 [&+div]:pt-3">
            <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-zinc-600 uppercase">{group.label}</p>
            {group.items.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={item.id === active ? "page" : undefined}
                onClick={item.onSelect}
                className="office-hub-link w-full"
              >
                <svg className="size-[17px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={icons[item.icon]} />
                </svg>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </nav>
  );
}
