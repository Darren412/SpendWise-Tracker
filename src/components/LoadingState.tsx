/** Skeleton loading placeholder with a consistent card shape. */
export default function LoadingState({ lines = 3, label = 'Loading…' }: { lines?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} style={{ padding: '20px' }}>
      <div className="skeleton" style={{ height: 18, width: '40%', borderRadius: 6, marginBottom: 14 }} />
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="skeleton"
          style={{ height: 12, width: `${88 - i * 14}%`, borderRadius: 6, marginBottom: 10 }}
        />
      ))}
    </div>
  );
}
