"use client";

// Луғатҳои иерархия (лоиҳа -> бино -> блок/даромадгоҳ/ошёна) ва навъҳои воҳид.
// Ҳар рӯйхат бо `page_size=200` (ҳадди backend) гирифта мешавад.

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Block, Building, Entrance, Floor, Project, UnitType } from "@buildhub/types";

const PAGE_SIZE = 200;

export interface Hierarchy {
  projects: Project[];
  buildings: Building[];
  blocks: Block[];
  entrances: Entrance[];
  floors: Floor[];
  unitTypes: UnitType[];
}

export function useHierarchy(projectId: string, buildingId: string): Hierarchy {
  const { client } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [entrances, setEntrances] = useState<Entrance[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [unitTypes, setUnitTypes] = useState<UnitType[]>([]);

  useEffect(() => {
    let alive = true;
    client
      .projects({ page_size: PAGE_SIZE })
      .then((r) => {
        if (alive) setProjects(r.results);
      })
      .catch(() => undefined);
    client
      .unitTypes({ page_size: PAGE_SIZE })
      .then((r) => {
        if (alive) setUnitTypes(r.results);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [client]);

  useEffect(() => {
    let alive = true;
    if (!projectId) {
      setBuildings([]);
      return () => {
        alive = false;
      };
    }
    client
      .buildings({ project: projectId, page_size: PAGE_SIZE })
      .then((r) => {
        if (alive) setBuildings(r.results);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [client, projectId]);

  useEffect(() => {
    let alive = true;
    if (!buildingId) {
      setBlocks([]);
      setEntrances([]);
      setFloors([]);
      return () => {
        alive = false;
      };
    }
    const params = { building: buildingId, page_size: PAGE_SIZE };
    client
      .blocks(params)
      .then((r) => {
        if (alive) setBlocks(r.results);
      })
      .catch(() => undefined);
    client
      .entrances(params)
      .then((r) => {
        if (alive) setEntrances(r.results);
      })
      .catch(() => undefined);
    client
      .floors(params)
      .then((r) => {
        if (alive) setFloors(r.results);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [client, buildingId]);

  return { projects, buildings, blocks, entrances, floors, unitTypes };
}
