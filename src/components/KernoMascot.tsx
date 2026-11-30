import mascotUrl from "@/assets/kerno-mascot.png";

/**
 * Талисман Kerno — исходная 3D-фигурка чиби в деловом костюме.
 * PNG с прозрачным фоном, поэтому корректно ложится на любую тему.
 */
export function KernoMascot({ className }: { className?: string }) {
  return (
    <img
      className={className}
      src={mascotUrl}
      alt="Талисман Kerno — фигурка в деловом костюме"
      width={832}
      height={1248}
      draggable={false}
    />
  );
}
