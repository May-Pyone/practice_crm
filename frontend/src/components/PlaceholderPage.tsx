type PlaceholderPageProps = {
  eyebrow: string;
  title: string;
  description: string;
  nextStep: string;
};

export function PlaceholderPage({ eyebrow, title, description, nextStep }: PlaceholderPageProps) {
  return (
    <div className="empty-panel">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p>{description}</p>
      <p className="next-step"><strong>Next:</strong> {nextStep}</p>
    </div>
  );
}

