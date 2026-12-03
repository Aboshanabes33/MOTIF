export interface DeveloperModePreference {
    enabled: {
        getSnapshot(): boolean;
        subscribe(listener: () => void): () => void;
    };
    setEnabled(enabled: boolean): Promise<void>;
}
/** Uses the existing Host-backed preference that already gates real Harness tools. */
export declare function useDeveloperMode(preference?: DeveloperModePreference): boolean;
export declare function DeveloperModeSection({ preference }: {
    preference?: DeveloperModePreference;
}): import("react").JSX.Element;
//# sourceMappingURL=DeveloperMode.d.ts.map