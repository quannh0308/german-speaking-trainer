interface LicenseBadgeProps {
  monetizable: boolean;
}

function LicenseBadge({ monetizable }: LicenseBadgeProps) {
  const label = monetizable ? 'Monetizable' : 'Personal Use';
  const colors = monetizable
    ? 'bg-success-soft text-success-strong'
    : 'bg-warning-soft text-warning-strong';

  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${colors}`}
    >
      {label}
    </span>
  );
}

export default LicenseBadge;
