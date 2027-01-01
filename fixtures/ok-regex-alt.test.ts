export function validAlternation(): RegExp {
  return new RegExp("a|b");
}

export function escapedPipeLiterals(): RegExp {
  return new RegExp("a\\|\\|b");
}

export function escapedTrailingPipe(): RegExp {
  return new RegExp("a\\|");
}