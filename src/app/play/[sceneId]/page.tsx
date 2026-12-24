import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { listSamples } from "@/app/read/samples";
import { StageScreen } from "@/components/stage/StageScreen";
import { say } from "@/lib/client/stage/words";
import { listScenes } from "../scenes";

export async function generateStaticParams() {
  return (await listScenes()).map((s) => ({ sceneId: s.id }));
}

export async function generateMetadata({ params }: PageProps<"/play/[sceneId]">): Promise<Metadata> {
  const { sceneId } = await params;
  const scene = (await listScenes()).find((s) => s.id === sceneId);
  return scene ? { title: `${scene.title}, a scene to act`, description: scene.blurb } : { title: say.kicker };
}

export default function PlayPage({ params }: PageProps<"/play/[sceneId]">) {
  return (
    <Suspense fallback={<p className="center-note">{say.opening}</p>}>
      <Play params={params} />
    </Suspense>
  );
}

async function Play({ params }: Pick<PageProps<"/play/[sceneId]">, "params">) {
  const { sceneId } = await params;
  const scene = (await listScenes()).find((s) => s.id === sceneId);
  if (!scene) notFound();
  const source = (await listSamples()).find((b) => b.title === scene.title && b.author === scene.author);
  return <StageScreen key={scene.id} scene={scene} sourceId={source?.id ?? null} />;
}
