export function doublePipeEmptyAlt(): RegExp {
  return new RegExp("a||b");
}

export function leadingPipeEmptyAlt(): RegExp {
  return new RegExp("|a");
}

export function trailingPipeEmptyAlt(): RegExp {
  return new RegExp("a|");
}