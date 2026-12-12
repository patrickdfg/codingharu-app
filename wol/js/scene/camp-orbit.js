// 서버 판정, 월드의 실제 위치와 포획 단추가 동일한 궤도를 사용한다.
export function animalPosition(animal, now) {
  const angle = (now - animal.born) * animal.speed / (1000 * animal.range) + animal.slot;
  return { x: animal.cx + animal.range * Math.cos(angle), z: animal.cz + animal.range * 0.55 * Math.sin(angle) };
}
