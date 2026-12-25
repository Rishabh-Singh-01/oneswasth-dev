import { createBrowserRouter } from "react-router";
import { config } from "../config";
import { AuthProvider, Gate } from "../features/auth";
import { LoginPage } from "../pages/auth/LoginPage";
import { RoleOnly } from "./shell/RoleOnly";
import { ShellRoute } from "./shell/ShellRoute";

/** Every screen but sign-in is split out of the initial bundle (PERF-WEB-2). */
const lazyPage =
  <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  async () => ({ Component: (await load())[name] });

export const routes = [
  {
    element: <AuthProvider />,
    children: [
      { path: "/login", element: <LoginPage /> },
      {
        element: <Gate allow="change-password" />,
        children: [
          {
            path: "/change-password",
            lazy: lazyPage(() => import("../pages/auth/ChangePasswordPage"), "ChangePasswordPage"),
          },
        ],
      },
      {
        element: <Gate allow="inactive" />,
        children: [
          {
            path: "/inactive",
            lazy: lazyPage(() => import("../pages/auth/InactiveClinicPage"), "InactiveClinicPage"),
          },
        ],
      },
      {
        element: <Gate allow={["ok", "setup"]} />,
        children: [
          {
            // The signed-in frame (rail, drawer) is not needed to sign in.
            lazy: lazyPage(() => import("./shell/AppShell"), "AppShell"),
            children: [
              {
                path: "/profile",
                lazy: lazyPage(() => import("../pages/account/ProfilePage"), "ProfilePage"),
              },
              {
                path: "/clinic-settings",
                lazy: lazyPage(
                  () => import("../pages/clinic/ClinicSettingsPage"),
                  "ClinicSettingsPage",
                ),
              },
              {
                element: <RoleOnly allow={["owner"]} />,
                children: [
                  {
                    path: "/setup",
                    lazy: lazyPage(
                      () => import("../pages/setup/SetupSummaryPage"),
                      "SetupSummaryPage",
                    ),
                  },
                  {
                    path: "/setup/profile",
                    lazy: lazyPage(
                      () => import("../pages/setup/ClinicProfilePage"),
                      "ClinicProfilePage",
                    ),
                  },
                  {
                    path: "/setup/hours",
                    lazy: lazyPage(() => import("../pages/setup/HoursPage"), "HoursPage"),
                  },
                  {
                    path: "/setup/contact",
                    lazy: lazyPage(() => import("../pages/setup/ContactPage"), "ContactPage"),
                  },
                  {
                    path: "/setup/doctors",
                    lazy: lazyPage(() => import("../pages/setup/DoctorsPage"), "DoctorsPage"),
                  },
                  {
                    path: "/setup/doctors/:doctorId",
                    lazy: lazyPage(
                      () => import("../pages/setup/DoctorDetailPage"),
                      "DoctorDetailPage",
                    ),
                  },
                  {
                    path: "/setup/receptionists",
                    lazy: lazyPage(
                      () => import("../pages/setup/ReceptionistsPage"),
                      "ReceptionistsPage",
                    ),
                  },
                ],
              },
              {
                element: <RoleOnly allow={["receptionist"]} />,
                children: [
                  {
                    path: "/queue",
                    lazy: lazyPage(() => import("../pages/queue/QueuePage"), "QueuePage"),
                  },
                  {
                    path: "/queue/add",
                    lazy: lazyPage(() => import("../pages/queue/AddWalkInPage"), "AddWalkInPage"),
                  },
                  {
                    path: "/patients",
                    lazy: lazyPage(
                      () => import("../pages/patients/PatientListPage"),
                      "PatientListPage",
                    ),
                  },
                  {
                    path: "/patients/new",
                    lazy: lazyPage(
                      () => import("../pages/patients/RegisterPatientPage"),
                      "RegisterPatientPage",
                    ),
                  },
                  {
                    path: "/patients/:patientId/edit",
                    lazy: lazyPage(
                      () => import("../pages/patients/EditPatientPage"),
                      "EditPatientPage",
                    ),
                  },
                ],
              },
              {
                element: <RoleOnly allow={["doctor"]} />,
                children: [
                  {
                    path: "/my-queue",
                    lazy: lazyPage(() => import("../pages/queue/MyQueuePage"), "MyQueuePage"),
                  },
                  {
                    path: "/my-availability",
                    lazy: lazyPage(
                      () => import("../pages/queue/MyAvailabilityPage"),
                      "MyAvailabilityPage",
                    ),
                  },
                  {
                    path: "/patient-search",
                    lazy: lazyPage(
                      () => import("../pages/patients/PatientSearchPage"),
                      "PatientSearchPage",
                    ),
                  },
                ],
              },
              {
                element: <RoleOnly allow={["receptionist", "doctor"]} />,
                children: [
                  {
                    path: "/patients/:patientId",
                    lazy: lazyPage(
                      () => import("../pages/patients/PatientProfilePage"),
                      "PatientProfilePage",
                    ),
                  },
                  {
                    path: "/visits/:visitId",
                    lazy: lazyPage(
                      () => import("../pages/visits/VisitDetailPage"),
                      "VisitDetailPage",
                    ),
                  },
                ],
              },
              { path: "*", element: <ShellRoute /> },
            ],
          },
        ],
      },
    ],
  },
  // Dev-only catalog, split into its own chunk so it never weighs on the initial bundle.
  ...(config.showDevRoutes
    ? [
        {
          path: "/dev/components",
          lazy: async () => ({
            Component: (await import("../pages/dev/ComponentsPage")).ComponentsPage,
          }),
        },
      ]
    : []),
];

export const router = createBrowserRouter(routes);
