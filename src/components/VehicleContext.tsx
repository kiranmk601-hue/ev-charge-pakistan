"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { PAKISTAN_EV_CATALOG } from "@/data/pakistan-vehicles";
import { VehicleProfile } from "@/types/ev";

interface VehicleContextValue {
  activeVehicle: VehicleProfile;
  setActiveVehicle: (vehicle: VehicleProfile) => void;
  savedVehicles: VehicleProfile[];
  refreshSavedVehicles: () => Promise<void>;
}

const STORAGE_KEY = "evpk_active_vehicle_v1";

const VehicleContext = createContext<VehicleContextValue | null>(null);

export function VehicleProvider({ children }: { children: React.ReactNode }) {
  const [activeVehicle, setActiveVehicleState] = useState<VehicleProfile>(
    PAKISTAN_EV_CATALOG[0]
  );
  const [savedVehicles, setSavedVehicles] = useState<VehicleProfile[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as VehicleProfile;
        if (parsed?.make && parsed?.supportedConnectors?.length) {
          setActiveVehicleState(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refreshSavedVehicles = async () => {
    try {
      const res = await fetch("/api/vehicles");
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated: boolean;
        vehicles: VehicleProfile[];
      };
      setSavedVehicles(data.vehicles ?? []);
    } catch {
      // Ignore offline
    }
  };

  useEffect(() => {
    void refreshSavedVehicles();
  }, []);

  const setActiveVehicle = (vehicle: VehicleProfile) => {
    setActiveVehicleState(vehicle);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(vehicle));
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <VehicleContext.Provider
      value={{
        activeVehicle,
        setActiveVehicle,
        savedVehicles,
        refreshSavedVehicles,
      }}
    >
      {children}
    </VehicleContext.Provider>
  );
}

export function useVehicle() {
  const ctx = useContext(VehicleContext);
  if (!ctx) {
    throw new Error("useVehicle must be used within VehicleProvider");
  }
  return ctx;
}
