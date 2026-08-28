import db from "../config/db.js";

import {
  getGoogleBusyWindows,
} from "./googleCalendar.service.js";

const DEFAULT_TIMEZONE = "America/Santiago";

const ACTIVE_BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
];

/* ============================================
   HELPERS
============================================ */

const timeToMinutes = (time) => {
  if (!time) return null;

  const [hours, minutes] = time
    .toString()
    .split(":")
    .map(Number);

  return hours * 60 + minutes;
};

const minutesToTime = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(
    mins
  ).padStart(2, "0")}`;
};

const rangesOverlap = (
  startA,
  endA,
  startB,
  endB
) => {
  return startA < endB && endA > startB;
};

const createAvailabilityError = (
  message,
  statusCode = 400
) => {
  const error = new Error(message);
  error.statusCode = statusCode;

  return error;
};

/* ============================================
   GET CONSULTING SERVICE
============================================ */

const getConsultingService = async (
  consultingServiceId
) => {
  const result = await db.query(
    `
    SELECT
      id,
      name,
      slug,
      minimum_duration_minutes,
      hourly_rate,
      billing_increment_minutes,
      currency,
      mode,
      is_active
    FROM consulting_services
    WHERE id = $1
      AND is_active = TRUE
    LIMIT 1
    `,
    [consultingServiceId]
  );

  if (result.rows.length === 0) {
    throw createAvailabilityError(
      "Servicio de consultoría no encontrado o inactivo",
      404
    );
  }

  return result.rows[0];
};

/* ============================================
   VALIDATE DURATION
============================================ */

const validateDuration = (
  service,
  durationMinutes
) => {
  const duration = Number(durationMinutes);

  if (!Number.isInteger(duration)) {
    throw createAvailabilityError(
      "La duración debe ser un número entero"
    );
  }

  if (
    duration <
    service.minimum_duration_minutes
  ) {
    throw createAvailabilityError(
      `La duración mínima para esta consultoría es de ${service.minimum_duration_minutes} minutos`
    );
  }

  if (duration > 480) {
    throw createAvailabilityError(
      "La duración máxima permitida es de 480 minutos"
    );
  }

  if (
    duration %
      service.billing_increment_minutes !==
    0
  ) {
    throw createAvailabilityError(
      `La duración debe respetar incrementos de ${service.billing_increment_minutes} minutos`
    );
  }

  return duration;
};

/* ============================================
   GET WEEKLY RULES FOR DATE
============================================ */

const getAvailabilityRules = async (
  date
) => {
  const result = await db.query(
    `
    SELECT
      id,
      day_of_week,
      start_time,
      end_time,
      timezone,
      slot_interval_minutes
    FROM availability_rules
    WHERE is_active = TRUE

      AND day_of_week =
        EXTRACT(
          ISODOW FROM $1::date
        )

      AND (
        effective_from IS NULL
        OR effective_from <= $1::date
      )

      AND (
        effective_to IS NULL
        OR effective_to >= $1::date
      )

    ORDER BY start_time ASC
    `,
    [date]
  );

  return result.rows;
};

/* ============================================
   GET EXCEPTIONS FOR DATE
============================================ */

const getAvailabilityExceptions = async (
  date
) => {
  const result = await db.query(
    `
    SELECT
      id,
      exception_date,
      exception_type,
      start_time,
      end_time,
      timezone,
      slot_interval_minutes,
      repeats_yearly
    FROM availability_exceptions
    WHERE is_active = TRUE

      AND (
        exception_date = $1::date

        OR (
          repeats_yearly = TRUE

          AND EXTRACT(
            MONTH FROM exception_date
          ) =
          EXTRACT(
            MONTH FROM $1::date
          )

          AND EXTRACT(
            DAY FROM exception_date
          ) =
          EXTRACT(
            DAY FROM $1::date
          )
        )
      )

    ORDER BY
      exception_type ASC,
      start_time ASC NULLS FIRST
    `,
    [date]
  );

  return result.rows;
};

/* ============================================
   GET EXISTING BOOKINGS
============================================ */

const getExistingBookings = async (
  date
) => {
  const result = await db.query(
    `
    SELECT
      id,
      start_time,
      end_time,
      status
    FROM bookings
    WHERE booking_date = $1::date

      AND status IN (
        'PENDING'::booking_status,
        'CONFIRMED'::booking_status
      )

    ORDER BY start_time ASC
    `,
    [date]
  );

  return result.rows;
};

/* ============================================
   CURRENT LOCAL DATE/TIME
============================================ */

const getCurrentLocalTime = async (
  timezone
) => {
  const result = await db.query(
    `
    SELECT
      TO_CHAR(
        NOW() AT TIME ZONE $1,
        'YYYY-MM-DD'
      ) AS current_date,

      TO_CHAR(
        NOW() AT TIME ZONE $1,
        'HH24:MI:SS'
      ) AS current_time
    `,
    [timezone]
  );

  return result.rows[0];
};

/* ============================================
   GENERATE AVAILABLE SLOTS
============================================ */

export const generateAvailableSlots = async ({
  consultingServiceId,
  date,
  durationMinutes,
}) => {
  if (!consultingServiceId) {
    throw createAvailabilityError(
      "Debes seleccionar una consultoría"
    );
  }

  if (!date) {
    throw createAvailabilityError(
      "La fecha es obligatoria"
    );
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw createAvailabilityError(
      "La fecha debe utilizar formato YYYY-MM-DD"
    );
  }

  /* ========================================
     CONSULTING SERVICE
  ======================================== */

  const service =
    await getConsultingService(
      consultingServiceId
    );

  /* ========================================
     DURATION
  ======================================== */

  const duration = validateDuration(
    service,
    durationMinutes
  );

  /* ========================================
     LOCAL AVAILABILITY DATA
  ======================================== */

  const [
    weeklyRules,
    exceptions,
    existingBookings,
  ] = await Promise.all([
    getAvailabilityRules(date),
    getAvailabilityExceptions(date),
    getExistingBookings(date),
  ]);

  /* ========================================
     TIMEZONE
  ======================================== */

  const timezone =
    weeklyRules[0]?.timezone ||
    exceptions[0]?.timezone ||
    DEFAULT_TIMEZONE;

  /* ========================================
     CURRENT DATE/TIME
  ======================================== */

  const current =
    await getCurrentLocalTime(timezone);

  /* ========================================
     PAST DATE
  ======================================== */

  if (date < current.current_date) {
    return {
      service,
      date,
      timezone,
      duration_minutes: duration,
      total_amount: 0,
      slots: [],
    };
  }

  /* ========================================
     FULL DAY BLOCK
  ======================================== */

  const fullDayBlocked =
    exceptions.some(
      (exception) =>
        exception.exception_type ===
          "BLOCKED" &&
        exception.start_time === null &&
        exception.end_time === null
    );

  if (fullDayBlocked) {
    return {
      service,
      date,
      timezone,
      duration_minutes: duration,

      total_amount: calculateTotal(
        service.hourly_rate,
        duration
      ),

      slots: [],
    };
  }

  /* ========================================
     GOOGLE CALENDAR

     Google Calendar is checked after the
     local full-day block.

     If the day is completely blocked locally,
     there is no reason to query Google.
  ======================================== */

  const googleBusyWindows =
    await getGoogleBusyWindows({
      date,
      timezone,
    });

  /* ========================================
     ALLOWED WINDOWS
  ======================================== */

  const allowedWindows = [];

  for (const rule of weeklyRules) {
    allowedWindows.push({
      start: timeToMinutes(
        rule.start_time
      ),

      end: timeToMinutes(
        rule.end_time
      ),

      interval:
        rule.slot_interval_minutes,
    });
  }

  /* ========================================
     AVAILABLE EXCEPTIONS

     This allows opening an exceptional
     availability window even if the normal
     weekly schedule does not include it.
  ======================================== */

  for (const exception of exceptions) {
    if (
      exception.exception_type !==
      "AVAILABLE"
    ) {
      continue;
    }

    allowedWindows.push({
      start: timeToMinutes(
        exception.start_time
      ),

      end: timeToMinutes(
        exception.end_time
      ),

      interval:
        exception.slot_interval_minutes,
    });
  }

  /* ========================================
     PARTIAL BLOCKS
  ======================================== */

  const blockedWindows = exceptions
    .filter(
      (exception) =>
        exception.exception_type ===
          "BLOCKED" &&
        exception.start_time &&
        exception.end_time
    )
    .map((exception) => ({
      start: timeToMinutes(
        exception.start_time
      ),

      end: timeToMinutes(
        exception.end_time
      ),
    }));

  /* ========================================
     EXISTING BOOKINGS
  ======================================== */

  const bookingWindows =
    existingBookings.map(
      (booking) => ({
        start: timeToMinutes(
          booking.start_time
        ),

        end: timeToMinutes(
          booking.end_time
        ),
      })
    );

  /* ========================================
     CURRENT TIME
  ======================================== */

  const currentMinutes =
    date === current.current_date
      ? timeToMinutes(
          current.current_time
        )
      : null;

  /* ========================================
     GENERATE CANDIDATES
  ======================================== */

  const slotsMap = new Map();

  for (const window of allowedWindows) {
    let candidateStart = window.start;

    while (
      candidateStart + duration <=
      window.end
    ) {
      const candidateEnd =
        candidateStart + duration;

      /* ------------------------------------
         PAST TIME
      ------------------------------------ */

      if (
        currentMinutes !== null &&
        candidateStart <= currentMinutes
      ) {
        candidateStart +=
          window.interval;

        continue;
      }

      /* ------------------------------------
         BLOCKED EXCEPTION
      ------------------------------------ */

      const blocked =
        blockedWindows.some(
          (blockedWindow) =>
            rangesOverlap(
              candidateStart,
              candidateEnd,
              blockedWindow.start,
              blockedWindow.end
            )
        );

      if (blocked) {
        candidateStart +=
          window.interval;

        continue;
      }

      /* ------------------------------------
         EXISTING BOOKING
      ------------------------------------ */

      const occupied =
        bookingWindows.some(
          (bookingWindow) =>
            rangesOverlap(
              candidateStart,
              candidateEnd,
              bookingWindow.start,
              bookingWindow.end
            )
        );

      if (occupied) {
        candidateStart +=
          window.interval;

        continue;
      }

      /* ------------------------------------
         GOOGLE CALENDAR

         Any Google event marked as busy
         removes every candidate slot that
         overlaps with that event.
      ------------------------------------ */

      const googleOccupied =
        googleBusyWindows.some(
          (busyWindow) =>
            rangesOverlap(
              candidateStart,
              candidateEnd,
              busyWindow.start,
              busyWindow.end
            )
        );

      if (googleOccupied) {
        candidateStart +=
          window.interval;

        continue;
      }

      /* ------------------------------------
         VALID SLOT
      ------------------------------------ */

      const startTime =
        minutesToTime(candidateStart);

      const endTime =
        minutesToTime(candidateEnd);

      const key =
        `${startTime}-${endTime}`;

      slotsMap.set(key, {
        start_time: startTime,
        end_time: endTime,
      });

      candidateStart +=
        window.interval;
    }
  }

  /* ========================================
     SORT SLOTS
  ======================================== */

  const slots = Array.from(
    slotsMap.values()
  ).sort((a, b) =>
    a.start_time.localeCompare(
      b.start_time
    )
  );

  /* ========================================
     RESPONSE
  ======================================== */

  return {
    service,
    date,
    timezone,

    duration_minutes: duration,

    total_amount: calculateTotal(
      service.hourly_rate,
      duration
    ),

    slots,
  };
};

/* ============================================
   CALCULATE TOTAL
============================================ */

export const calculateTotal = (
  hourlyRate,
  durationMinutes
) => {
  const rate = Number(hourlyRate);

  const total =
    rate *
    (Number(durationMinutes) / 60);

  return Number(total.toFixed(2));
};