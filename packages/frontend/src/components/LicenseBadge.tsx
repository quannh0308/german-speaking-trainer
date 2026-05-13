interface LicenseBadgeProps {
  monetizable: boolean;
}

function LicenseBadge({ monetizable }: LicenseBadgeProps) {
  const label = monetizable ? 'Monetizable' : 'Personal Use';
  const colors = monetizable
    ? 'bg-green-100 text-green-800'
    : 'bg-yellow-100 text-yellow-800';

  return (
    <span
      className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${colors}`}
    >
      {label}
    </span>
  );
}

export default LicenseBadge;
