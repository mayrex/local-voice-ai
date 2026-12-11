import { Shell } from '@/components/layout/shell';

interface ShellLayoutProps {
  children: React.ReactNode;
}

export default function ShellLayout({ children }: ShellLayoutProps) {
  return <Shell>{children}</Shell>;
}
