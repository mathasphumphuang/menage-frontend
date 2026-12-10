// การ์ดแจ้งสถานะหน้าฟีเจอร์ที่เตรียมไว้สำหรับ Phase ถัดไป เพื่อไม่ให้กดเมนูแล้วเจอ 404
export function PhasePlaceholder({
  title,
  phase,
  description,
}: {
  title: string;
  phase: string;
  description: string;
}) {
  return (
    <div className="mx-auto max-w-4xl">
      <div className="rounded-md border border-slate-300/80 bg-white p-8 text-center">
        <span className="inline-block rounded border border-brand-600/30 bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
          {phase}
        </span>
        <h1 className="mt-3 text-lg font-bold text-slate-900">{title}</h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
          {description}
        </p>
      </div>
    </div>
  );
}
