import { render, screen } from "@testing-library/react";
import { MemoryRouter, NavLink } from "react-router";
import { describe, expect, it } from "vitest";
import { AuthSplitLayout } from "../../src/components/layout/AuthSplitLayout";
import { BrandPanel } from "../../src/components/layout/BrandPanel";
import { PageBody } from "../../src/components/layout/PageBody";
import { PageHeader } from "../../src/components/layout/PageHeader";
import { SideNav } from "../../src/components/layout/SideNav";
import { SideNavFooter } from "../../src/components/layout/SideNavFooter";
import { SideNavHeader } from "../../src/components/layout/SideNavHeader";
import { SideNavItem } from "../../src/components/layout/SideNavItem";
import { UserBlock } from "../../src/components/layout/UserBlock";
import { TabItem, Tabs } from "../../src/components/ui/tabs";

describe("AuthSplitLayout", () => {
  it("renders the brand panel, a single h1, the top bar, content and footer", () => {
    render(
      <AuthSplitLayout
        brand={
          <BrandPanel
            name="OneSwasth"
            chip="Portal"
            eyebrow="Eyebrow"
            headline="Headline"
            body="Body"
            items={[{ icon: "lock", title: "Pillar", body: "Pillar body" }]}
            footer={{ icon: "lock", label: "Encrypted" }}
          />
        }
        topBar={<span>Top</span>}
        panelHeader={<span>Header</span>}
        below="Below"
        title="Sign in"
        subtitle="Sub"
        footer="Foot"
      >
        <p>Form</p>
      </AuthSplitLayout>,
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Headline" })).toBeInTheDocument();
    expect(screen.getByText("Pillar")).toBeInTheDocument();
    for (const text of ["Top", "Header", "Form", "Below", "Foot", "Encrypted", "Portal"]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });
});

describe("PageHeader and PageBody", () => {
  it("renders title, description, status and actions, and spans the full width", () => {
    render(
      <>
        <PageHeader
          title="Profile"
          description="Desc"
          status={<span>Active</span>}
          actions={<button type="button">Do</button>}
        />
        <PageBody data-testid="body" />
      </>,
    );
    expect(screen.getByRole("heading", { name: "Profile" })).toBeInTheDocument();
    expect(screen.getByText("Desc")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByTestId("body")).toHaveClass("w-full");
  });
});

describe("SideNav", () => {
  it("slots icon and count into a router link and marks the current page", () => {
    render(
      <MemoryRouter initialEntries={["/queue"]}>
        <SideNav
          label="Primary"
          header={
            <SideNavHeader logo={<b>Logo</b>} subtitle="Arogya Clinic" badge={<i>Doctor</i>} />
          }
          footer={
            <SideNavFooter>
              <UserBlock asChild name="Ravi Kumar" subtitle="Doctor">
                <NavLink to="/profile" />
              </UserBlock>
            </SideNavFooter>
          }
        >
          <SideNavItem asChild icon="format_list_numbered" count={4}>
            <NavLink to="/queue">Queue</NavLink>
          </SideNavItem>
          <SideNavItem asChild icon="home">
            <NavLink to="/">Home</NavLink>
          </SideNavItem>
        </SideNav>
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Primary" });
    const queue = screen.getByRole("link", { name: /queue/i });
    expect(nav).toContainElement(queue);
    expect(queue).toHaveAttribute("aria-current", "page");
    expect(queue).toHaveTextContent("format_list_numbered");
    expect(queue).toHaveTextContent("4");
    expect(screen.getByRole("link", { name: /home/i })).not.toHaveAttribute("aria-current");
    const profile = screen.getByRole("link", { name: /ravi kumar/i });
    expect(profile).toHaveAttribute("href", "/profile");
    expect(profile).toHaveTextContent("RK");
    expect(screen.getByText("Arogya Clinic")).toBeInTheDocument();
  });
});

describe("TabItem asChild", () => {
  it("renders the count next to the slotted link label", () => {
    render(
      <MemoryRouter>
        <Tabs aria-label="T">
          <TabItem asChild count={2}>
            <NavLink to="/due">Due</NavLink>
          </TabItem>
        </Tabs>
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /due/i })).toHaveTextContent("2");
  });
});
