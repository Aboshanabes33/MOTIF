/**
 * Copy JSON-shaped runtime output while removing an operation-local secret.
 * Does not serialize the secret into diagnostics or change the input object.
 */
export declare function redactCredential<T>(value: T, secret: string): T;
//# sourceMappingURL=redact.d.ts.map