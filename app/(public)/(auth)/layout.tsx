export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-md content-center px-4 py-12">
      <div className="animate-rise rounded-3xl border bg-card p-6 shadow-card sm:p-8">{children}</div>
    </div>
  );
}
