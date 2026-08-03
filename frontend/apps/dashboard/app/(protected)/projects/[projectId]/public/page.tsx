"use client";

import { useParams } from "next/navigation";

import { ProjectPublicEditor } from "../../../../features/project-public";

export default function ProjectPublicPage() {
  const { projectId } = useParams<{ projectId: string }>();
  return <ProjectPublicEditor projectId={projectId} />;
}
