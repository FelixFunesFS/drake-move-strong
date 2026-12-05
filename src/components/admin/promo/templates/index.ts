import type { ComponentType } from "react";
import type { TemplateProps } from "../frame";
import type { PromoTemplateId } from "../types";
import { DuoFrame, EventPlate, FloatingCard } from "./photoLed";
import { OfferSpotlight, QuoteMonolith, ScheduleBoard, TypeInterlock } from "./typeLed";

/** One renderer per layout. Each draws the same slide on every export size from the shared frame metrics. */
export const TEMPLATE_RENDERERS: Record<PromoTemplateId, ComponentType<TemplateProps>> = {
  "floating-card": FloatingCard,
  "type-interlock": TypeInterlock,
  "duo-frame": DuoFrame,
  "offer-spotlight": OfferSpotlight,
  "quote-monolith": QuoteMonolith,
  "event-plate": EventPlate,
  "schedule-board": ScheduleBoard,
};
