import { PageHeader } from '@/components/shared/page-header';
import { CapabilityList } from '@/components/skills/capability-list';

export default function SkillsPage() {
  return (
    <div className="p-6">
      <div className="mx-auto flex h-[calc(100vh-var(--topbar-height)-3rem)] max-w-6xl flex-col">
        <PageHeader
          title="Capacità"
          description="Cosa sa fare Jarvis e quali servizi sono pronti"
        />
        <div className="flex-1 overflow-hidden">
          <CapabilityList />
        </div>
      </div>
    </div>
  );
}
