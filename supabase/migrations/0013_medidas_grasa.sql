-- Porcentaje de grasa corporal en cada medición (opcional).
-- Las mediciones ya se pueden editar: la política medidas_editar existe desde 0001.
alter table public.medidas
  add column grasa numeric(4,1)
  check (grasa is null or grasa between 2 and 70);
