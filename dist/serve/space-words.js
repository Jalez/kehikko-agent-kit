import { spaceWords } from 'kehikot-module-protocol';
export function placeSpace(place, options = {}) {
    return spaceWords({
        epic: place.epic,
        parts: place.parts.map((id, i) => ({ id, ...(place.partNames?.[i] ? { name: place.partNames[i] } : {}) })),
        space: place.space?.length ? place.space : null,
    }, { ids: options.ids === true });
}
