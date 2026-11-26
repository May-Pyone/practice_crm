import type { PipelineStage } from '../types/crm';

type PipelineStageTabsProps = {
  stages: PipelineStage[];
  activeStageId?: string | null;
  onSelect: (stage: PipelineStage) => void;
  label: string;
};

export function PipelineStageTabs({ stages, activeStageId, onSelect, label }: PipelineStageTabsProps) {
  const regularStages = stages.filter((stage) => !stage.isWon && !stage.isLost);
  const outcomeStages = stages.filter((stage) => stage.isWon || stage.isLost);

  return <nav className="pipeline-stage-tabs" aria-label={label}>
    <div className="pipeline-stage-tabs-scroll">
      {regularStages.map((stage) => <button key={stage.id} type="button" className={`pipeline-stage-tab${activeStageId === stage.id ? ' active' : ''}`} onClick={() => onSelect(stage)} aria-pressed={activeStageId === stage.id}>{stage.name}</button>)}
    </div>
    <div className="pipeline-outcome-tabs">
      {outcomeStages.map((stage) => <button key={stage.id} type="button" className={`pipeline-stage-tab ${stage.isWon ? 'won-tab' : 'lost-tab'}${activeStageId === stage.id ? ' active' : ''}`} onClick={() => onSelect(stage)} aria-pressed={activeStageId === stage.id}>{stage.name}</button>)}
    </div>
  </nav>;
}
