/**
 * Bind a plugin's dictionaries into the function its presenter writes text with; the browser resolves the result in its
 * active language.
 * @param dictionaries - the plugin's dictionaries by language, English included.
 * @returns a function that renders one key in every language, replacing each `{name}` with `params[name]` and leaving a
 *   placeholder without a value as written.
 */
export function accountText(dictionaries) {
    return (key, params = {}) => {
        const fill = (template) => template.replace(/\{(\w+)\}/g, (placeholder, name) => params[name] ?? placeholder);
        const text = {};
        for (const [language, dictionary] of Object.entries(dictionaries))
            text[language] = fill(dictionary[key]);
        return { ...text, en: fill(dictionaries.en[key]) };
    };
}
//# sourceMappingURL=text.js.map