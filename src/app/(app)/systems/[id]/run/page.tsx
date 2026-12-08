import Link from "next/link";
import { notFound } from "next/navigation";
import { RunStageForm, type RunStage } from "@/components/systems/run-stage-form";
import { Card, Empty, PageHeader } from "@/components/ui";
import { getItems, getLocations, getStockLevels, getSystemFull, levelMap } from "@/lib/data";

export default async function RunPage({ params, searchParams }: PageProps<"/systems/[id]/run">) {
  const { id } = await params;
  const sp = await searchParams;
  const [full, items, locations, levels] = await Promise.all([
    getSystemFull(id),
    getItems(),
    getLocations(),
    getStockLevels(),
  ]);
  if (!full) notFound();
  const { system, stages, inputs } = full;
  const lm = levelMap(levels);
  const item = Object.fromEntries(items.map((i) => [i.id, i]));
  const loc = Object.fromEntries(locations.map((l) => [l.id, l]));
  const stores = locations
    .filter((l) => l.kind !== "stage")
    .sort((a, b) => (a.kind === "store" ? 0 : 1) - (b.kind === "store" ? 0 : 1));
  // stage buckets of other systems can also be a source if needed
  const sources = [...stores, ...locations.filter((l) => l.kind === "stage")];

  const runStages: RunStage[] = stages.map((s, idx) => {
    const prev = idx > 0 ? stages[idx - 1] : null;
    const prevItem = prev?.output_item_id ? item[prev.output_item_id] : null;
    const out = s.output_item_id ? item[s.output_item_id] : null;
    return {
      id: s.id,
      seq: s.seq,
      name: s.name,
      bucket: loc[s.location_id]?.name ?? "",
      output: out ? { name: out.name, uom: out.uom } : null,
      prev:
        prev && prevItem
          ? {
              name: prev.name,
              itemName: prevItem.name,
              bucket: loc[prev.location_id]?.name ?? "",
              available: lm.get(prevItem.id, prev.location_id),
              uom: prevItem.uom,
            }
          : null,
      inputs: inputs
        .filter((x) => x.stage_id === s.id)
        .map((x) => ({
          item_id: x.item_id,
          name: item[x.item_id]?.name ?? "?",
          uom: item[x.item_id]?.uom ?? "",
          qty_per_unit: x.qty_per_unit,
          available: Object.fromEntries(sources.map((l) => [l.id, lm.get(x.item_id, l.id)])),
        })),
    };
  });

  const defaultStage = typeof sp.stage === "string" ? sp.stage : undefined;

  return (
    <>
      <PageHeader
        title={`Production run · ${system.name}`}
        subtitle="Move units through one process. Stock is checked and posted atomically."
        actions={
          <Link href={`/systems/${id}`} className="btn-secondary">
            ← Back to system
          </Link>
        }
      />
      <Card>
        {stages.length === 0 ? (
          <Empty>This system has no processes yet.</Empty>
        ) : (
          <RunStageForm
            systemId={id}
            stages={runStages}
            stores={sources.map((s) => ({ id: s.id, name: s.name }))}
            defaultStage={defaultStage}
          />
        )}
      </Card>
    </>
  );
}
