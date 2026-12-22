import { PageHeader } from '@/components/shared/page-header';
import { CapabilityList } from '@/components/skills/capability-list';

export default function SkillsPage() {
  return (
    <div className="p-6 pb-20">
      <div className="mx-auto max-w-6xl">
        <PageHeader
          title="Capacità"
          description="Cosa sa fare Jarvis e quali servizi sono pronti"
        />
        <CapabilityList />
      </div>
    </div>
  );
}
