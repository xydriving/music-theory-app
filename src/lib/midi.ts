export interface MidiCallbacks {
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff?: (midi: number) => void;
  onDeviceChange?: (deviceNames: string[]) => void;
}

export interface MidiConnection {
  supported: boolean;
  devices: string[];
  disconnect: () => void;
}

export async function connectWebMidi(callbacks: MidiCallbacks): Promise<MidiConnection> {
  if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) {
    return { supported: false, devices: [], disconnect: () => {} };
  }

  try {
    const access = await (navigator as Navigator & {
      requestMIDIAccess: () => Promise<MIDIAccess>;
    }).requestMIDIAccess();

    const bindInputs = (): string[] => {
      const names: string[] = [];
      access.inputs.forEach((input) => {
        if (input.name) names.push(input.name);
        input.onmidimessage = (event: MIDIMessageEvent) => {
          const data = event.data;
          if (!data || data.length < 3) return;
          const status = data[0] & 0xf0;
          const note = data[1];
          const velocity = data[2];
          if (status === 0x90 && velocity > 0) {
            callbacks.onNoteOn(note, velocity / 127);
          } else if (status === 0x80 || (status === 0x90 && velocity === 0)) {
            callbacks.onNoteOff?.(note);
          }
        };
      });
      callbacks.onDeviceChange?.(names);
      return names;
    };

    const devices = bindInputs();
    access.onstatechange = () => {
      bindInputs();
    };

    return {
      supported: true,
      devices,
      disconnect: () => {
        access.inputs.forEach((input) => {
          input.onmidimessage = null;
        });
        access.onstatechange = null;
      },
    };
  } catch {
    return { supported: false, devices: [], disconnect: () => {} };
  }
}
