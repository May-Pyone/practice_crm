type OutcomeToastProps = { outcome: 'WON' | 'LOST' };

export function OutcomeToast({ outcome }: OutcomeToastProps) {
  const won = outcome === 'WON';
  return <div className={`outcome-celebration ${won ? 'won' : 'lost'}`} role="status">
    <div className="outcome-celebration-card">
      <span className="outcome-spark spark-one" />
      <span className="outcome-spark spark-two" />
      <span className="outcome-spark spark-three" />
      <div className="outcome-icon" aria-hidden="true">{won ? '✓' : '×'}</div>
      <span className="outcome-kicker">{won ? 'Congratulations!' : 'Pipeline updated'}</span>
      <strong>{won ? 'Deal won' : 'Deal marked as lost'}</strong>
      <span className="outcome-message">{won ? 'This opportunity is now in the Won column.' : 'This opportunity is now in the Lost column.'}</span>
    </div>
  </div>;
}
