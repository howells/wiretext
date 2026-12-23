export const PanelHeader = ({
  onClose,
  title,
}: {
  onClose: () => void;
  title: string;
}) => (
  <div className="hidden shrink-0 items-center justify-between border-border border-b pl-3 compact:flex">
    <span className="text-text-dim text-xs uppercase tracking-wider">
      {title}
    </span>
    <button
      aria-label={`Close ${title.toLowerCase()}`}
      className="text-text-dim hover:text-text"
      onClick={onClose}
      type="button"
    >
      ×
    </button>
  </div>
);
