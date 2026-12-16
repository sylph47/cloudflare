import React from "react";
import {
  GameMetadata,
  getGameCatalogSnapshot,
  isGameCatalogHydratedFromApi,
  subscribeGameCatalog,
} from "../data/gameCatalog";
import { hydrateGameCatalogFromBackend } from "../services/api/game.service";

export function useGameCatalog() {
  const games = React.useSyncExternalStore<GameMetadata[]>(
    subscribeGameCatalog,
    getGameCatalogSnapshot,
    getGameCatalogSnapshot
  );

  React.useEffect(() => {
    if (!isGameCatalogHydratedFromApi()) {
      void hydrateGameCatalogFromBackend();
    }
  }, []);

  return {
    games,
    isHydratedFromApi: isGameCatalogHydratedFromApi(),
  };
}
