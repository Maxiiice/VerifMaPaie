import { HoursTabs } from "@/components/hours/hours-tabs";

export default function HoursLayout({ children }: LayoutProps<"/app/heures">) {
  return (
    <>
      <HoursTabs />
      {children}
    </>
  );
}
