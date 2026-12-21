interface LayoutProps {
  children: React.ReactNode;
}

// The entry story is a personal gift: no third-party branding on top of it.
export default function Layout({ children }: LayoutProps) {
  return children;
}
