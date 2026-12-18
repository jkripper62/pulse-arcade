// An ordinary production build always keeps the approved NOVA rules.
export const novaPreview = import.meta.env.MODE === 'nova-preview' || import.meta.env.MODE === 'development';
