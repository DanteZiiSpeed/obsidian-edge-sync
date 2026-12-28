export const Platform = {
  isMobile: false,
  isDesktop: true,
};

export async function requestUrl(_params: unknown): Promise<never> {
  throw new Error("requestUrl mock should not be called directly in unit tests; inject HttpTransport");
}

export class Plugin {}
export class Modal {}
export class PluginSettingTab {}
export class Setting {}
export class TFile {}
