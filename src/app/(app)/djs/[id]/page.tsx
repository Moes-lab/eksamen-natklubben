"use client";

import { useParams } from "next/navigation";
import { DirectoryStatsPage } from "@/components/directory";
import { idParam } from "@/components/filters";

export default function DjStatsPage() {
  const { id } = useParams<{ id: string }>();
  return <DirectoryStatsPage kind="dj" id={idParam(id)} />;
}
