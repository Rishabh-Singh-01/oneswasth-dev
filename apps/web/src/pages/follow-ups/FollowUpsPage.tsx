import { type FollowUp, REASON_MAX } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LoadMore } from "../../components/LoadMore";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Card } from "../../components/ui/card";
import { BookingDialog } from "../../features/appointments";
import { useReminderChannel } from "../../features/clinic";
import {
  CreateFollowUpButton,
  FollowUpDoctorFilter,
  FollowUpNote,
  FollowUpStats,
  FollowUpsTable,
  FollowUpTabs,
  followUpOptions,
  useFollowUpFilters,
  useFollowUps,
} from "../../features/follow-ups";
import { AddToQueueButton, StaleBanner, useDoctorChoices } from "../../features/queue";
import { findFollowUpPatient } from "./find-patient";

/** An appointment for the day it is due, or for today when that has passed. */
const bookingFor = (f: FollowUp, today: string) => ({
  patient: f.patient,
  doctorId: f.assignedDoctorId ?? "",
  date: f.dueDate < today ? today : f.dueDate,
  reason: f.instructions?.slice(0, REASON_MAX),
  followUp: { id: f.id, expectedVersion: f.version },
});

/** Reception's follow-ups: who should come back, and who has to be called. */
export function FollowUpsPage() {
  const { t } = useTranslation("followUps");
  const { view, doctorId, setDoctor, hrefOf } = useFollowUpFilters();
  const query = useFollowUps(view, doctorId);
  const people = useDoctorChoices();
  const options = followUpOptions(people, useReminderChannel());
  const [booking, setBooking] = useState<FollowUp>();
  const followUps = query.data?.pages.flatMap((p) => p.items) ?? [];
  const counts = query.data?.pages[0]?.counts;
  // As it is now: after a refusal the next try sends the current version.
  const booked = followUps.find((f) => f.id === booking?.id) ?? booking;
  return (
    <>
      <CommandBar
        title={t("title")}
        meta={t("meta")}
        actions={
          <>
            <FollowUpDoctorFilter
              doctors={people?.doctors ?? []}
              value={doctorId}
              onChange={setDoctor}
            />
            <span aria-hidden="true" className="h-5 w-px bg-outline-variant max-sm:hidden" />
            <CreateFollowUpButton options={options} findPatient={findFollowUpPatient} />
          </>
        }
        tabs={<FollowUpTabs view={view} counts={counts} hrefOf={hrefOf} />}
      />
      <PageBody>
        {query.data ? <StaleBanner query={query} body={t("stale")} /> : null}
        {counts ? <FollowUpStats counts={counts} /> : null}
        <Card>
          <QueryState
            query={query}
            keepData
            isEmpty={() => followUps.length === 0}
            empty={{ icon: "event_repeat", title: t("empty.title"), body: t("empty.body") }}
          >
            {() => (
              <FollowUpsTable
                followUps={followUps}
                options={options}
                onBook={setBooking}
                addToQueue={({ patient }) => <AddToQueueButton patient={patient} size="xs" />}
              />
            )}
          </QueryState>
          <LoadMore query={query} summary={t("showing", { count: followUps.length })} />
          {followUps.length > 0 ? <FollowUpNote /> : null}
        </Card>
      </PageBody>
      {booked && people ? (
        <BookingDialog
          start={bookingFor(booked, people.today)}
          doctors={people.doctors}
          today={people.today}
          onClose={() => setBooking(undefined)}
        />
      ) : null}
    </>
  );
}
