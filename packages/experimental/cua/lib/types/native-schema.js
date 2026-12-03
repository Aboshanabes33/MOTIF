/** Build-time native admission metadata derived from the shared operation definitions. */
import { z } from 'zod';
import { NativeOnlyOperations, NativeResourceParameters, Request } from "./protocol.js";
function object(schema) {
    if (schema === undefined || typeof schema === 'boolean')
        throw new Error('CUA protocol requires an object schema at this position');
    return schema;
}
function variants(schema) { return schema.anyOf ?? schema.oneOf ?? [schema]; }
/**
 * Derive native request schemas and admission fields from the shared operation definitions.
 * @param platformFields Additional native protocol fields accepted by the provider.
 * @param privateOperations Additional provider-only request schemas.
 * @returns Native field and enum tables and the complete wire schema.
 */
export function nativeProtocol(platformFields = {}, privateOperations = []) {
    const resources = new Map(Object.entries({ ...NativeResourceParameters, ...platformFields }));
    const schemas = [...Request.options, ...NativeOnlyOperations, ...privateOperations]
        .map(schema => z.toJSONSchema(schema));
    const fields = new Map();
    const enums = new Map();
    for (const schema of schemas) {
        const method = object(schema.properties?.method).const;
        if (typeof method !== 'string')
            throw new Error('CUA method must be one string literal');
        const nativeVariants = variants(object(schema.properties?.params)).filter((variant) => {
            const relative = variant.properties?.relative;
            return relative === undefined || typeof relative === 'boolean' || relative.const !== true;
        });
        const params = nativeVariants.length === 1 ? object(nativeVariants[0]) : { anyOf: nativeVariants };
        schema.properties = { ...schema.properties, params };
        const extension = resources.get(method);
        for (const variant of variants(params)) {
            // The Host resolves image pixels and relative coordinates before native dispatch.
            if (variant.properties)
                delete variant.properties.relative;
            if (variant.required)
                variant.required = variant.required.filter(name => name !== 'relative');
            if (extension !== undefined) {
                const extra = z.toJSONSchema(extension);
                if (variant.type !== 'object')
                    throw new Error(`Host fields require object parameters: ${method}`);
                variant.properties = { ...variant.properties, ...extra.properties };
                variant.required = [...new Set([...(variant.required ?? []), ...(extra.required ?? [])])];
            }
        }
        schema.properties = { id: { type: 'string' }, ...schema.properties };
        schema.required = ['id', 'method', 'params'];
        // Each embedded resource resolves its recursive JSON value references against its own definitions.
        if (schema.$defs)
            schema.$id = `urn:deepseek-harness:cua:request:${method}`;
        delete schema.$schema;
        const names = new Set();
        const values = new Map();
        for (const variant of variants(params)) {
            for (const [name, raw] of Object.entries(variant.properties ?? {})) {
                names.add(name);
                const property = object(raw);
                const item = property.type === 'array' && !Array.isArray(property.items) ? object(property.items) : property;
                const allowed = item.enum?.filter((value) => typeof value === 'string');
                if (allowed?.length) {
                    const union = values.get(name) ?? new Set();
                    for (const value of allowed)
                        union.add(value);
                    values.set(name, union);
                }
            }
        }
        fields.set(method, names);
        if (values.size)
            enums.set(method, values);
    }
    return { fields, enums, json: JSON.stringify({
            $schema: 'https://json-schema.org/draft/2020-12/schema',
            $comment: 'Generated from the shared CUA operation schema. Do not edit.',
            title: 'dsh-cua native request',
            description: 'The Host resolves resource limits before dispatch. Private continuations are available only to the Host. App handles and snapshots belong to one helper; coordinates use window-local native units.',
            oneOf: schemas,
        }, null, 2) + '\n' };
}
//# sourceMappingURL=native-schema.js.map