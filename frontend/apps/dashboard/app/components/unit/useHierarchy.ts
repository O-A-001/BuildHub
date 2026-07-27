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
  /**
   * Оё ҳамаи луғатҳои барои интихобкунандаҳо зарурӣ бор шудаанд.
   *
   * Ин НЕ танҳо барои нишондоди «Боркунӣ...» лозим аст. `<select>`-и React бо
   * қимате, ки ҳанӯз дар `options` нест, ХОЛӢ render мешавад. Агар корбар (ё
   * автоматика) дар ҳамон лаҳза формаро фиристад, санҷиши маҳаллӣ «бино
   * интихоб нашудааст» мегӯяд ва фиристодан манъ мешавад — гарчанде қимат дар
   * ҳолати форма мавҷуд аст. Ин аломат ба форма имкон медиҳад то ба ин лаҳза
   * тайёр будани худро эълон накунад.
   */
  ready: boolean;
}

export function useHierarchy(projectId: string, buildingId: string): Hierarchy {
  const { client } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [entrances, setEntrances] = useState<Entrance[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [unitTypes, setUnitTypes] = useState<UnitType[]>([]);
  //: Кадом дархостҳо ҷавоб гирифтанд. Ҳар калид як гурӯҳи мустақил аст.
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const mark = (key: string) => setLoaded((prev) => ({ ...prev, [key]: true }));

  useEffect(() => {
    let alive = true;
    client
      .projects({ page_size: PAGE_SIZE })
      .then((r) => {
        if (alive) setProjects(r.results);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) mark("projects");
      });
    client
      .unitTypes({ page_size: PAGE_SIZE })
      .then((r) => {
        if (alive) setUnitTypes(r.results);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) mark("unitTypes");
      });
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
      .catch(() => undefined)
      .finally(() => {
        if (alive) mark("buildings");
      });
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
      .catch(() => undefined)
      .finally(() => {
        if (alive) mark("blocks");
      });
    client
      .entrances(params)
      .then((r) => {
        if (alive) setEntrances(r.results);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) mark("entrances");
      });
    client
      .floors(params)
      .then((r) => {
        if (alive) setFloors(r.results);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) mark("floors");
      });
    return () => {
      alive = false;
    };
  }, [client, buildingId]);

  // Луғатҳои бе шарт ҳамеша талаб мешаванд; ба scope вобастаҳо танҳо вақте, ки
  // scope интихоб шудааст — вагарна формаи холӣ ҳеҷ гоҳ тайёр намешуд.
  const ready =
    Boolean(loaded.projects && loaded.unitTypes) &&
    (!projectId || Boolean(loaded.buildings)) &&
    (!buildingId || Boolean(loaded.blocks && loaded.entrances && loaded.floors));

  return { projects, buildings, blocks, entrances, floors, unitTypes, ready };
}
