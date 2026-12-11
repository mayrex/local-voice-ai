import { PageHeader } from '@/components/shared/page-header';
import { CapabilityList } from '@/components/skills/capability-list';

export default function SkillsPage() {
  return (
    <div className="p-6">
      <div className="flex h-[calc(100vh-var(--topbar-height)-3rem)] flex-col">
        <PageHeader
          title="Skills & Tools"
          description="Capacità disponibili e stato dei servizi di Jarvis"
        />
        <div className="flex-1 overflow-hidden">
          <CapabilityList />
        </div>
      </div>
    </div>
  );
}
