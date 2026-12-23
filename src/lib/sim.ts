export interface SimDevice {
  udid: string;
  state: string;
  name?: string;
}

export function parseSimDevices(json: string): SimDevice[] {
  const out: SimDevice[] = [];
  try {
    const data = JSON.parse(json) as {
      devices: Record<
        string,
        Array<{ udid: string; state: string; name?: string }>
      >;
    };
    for (const list of Object.values(data.devices)) {
      for (const device of list)
        out.push({ udid: device.udid, state: device.state, name: device.name });
    }
  } catch {
    return [];
  }
  return out;
}

export function firstBooted(json: string): string | undefined {
  return parseSimDevices(json).find((d) => d.state === "Booted")?.udid;
}
