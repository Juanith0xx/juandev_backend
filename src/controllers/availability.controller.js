import {
  generateAvailableSlots,
} from "../services/availability.service.js";

/* ============================================
   GET AVAILABLE SLOTS
============================================ */

export const getAvailableSlots = async (
  req,
  res
) => {
  try {
    const {
      consulting_service_id,
      date,
      duration_minutes,
    } = req.query;

    if (!consulting_service_id) {
      return res.status(400).json({
        success: false,
        message:
          "consulting_service_id es obligatorio",
      });
    }

    if (!date) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha es obligatoria",
      });
    }

    if (!duration_minutes) {
      return res.status(400).json({
        success: false,
        message:
          "duration_minutes es obligatorio",
      });
    }

    const availability =
      await generateAvailableSlots({
        consultingServiceId:
          consulting_service_id,

        date,

        durationMinutes:
          duration_minutes,
      });

    return res.status(200).json({
      success: true,

      date: availability.date,

      timezone:
        availability.timezone,

      consulting_service: {
        id:
          availability.service.id,

        name:
          availability.service.name,

        slug:
          availability.service.slug,

        hourly_rate:
          availability.service
            .hourly_rate,

        currency:
          availability.service.currency,

        minimum_duration_minutes:
          availability.service
            .minimum_duration_minutes,

        billing_increment_minutes:
          availability.service
            .billing_increment_minutes,
      },

      duration_minutes:
        availability.duration_minutes,

      total_amount:
        availability.total_amount,

      total:
        availability.slots.length,

      slots: availability.slots,
    });
  } catch (error) {
    console.error(
      "Error getAvailableSlots:",
      error
    );

    return res
      .status(error.statusCode || 500)
      .json({
        success: false,
        message:
          error.message ||
          "Error obteniendo horarios disponibles",
      });
  }
};