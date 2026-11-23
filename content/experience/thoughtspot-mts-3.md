---
title: "Member of Technical Staff 3 - Thoughtspot"
description: "Thoughtspot | Hyderabad, India"
dateString: August 2025 - Present
draft: false
tags: ["Java", "Golang", "Python", "React", "Typescript"]
showToc: false
weight: 10
hideAuthor: true
hideSummary: true
showCompany: true
--- 

### Description

August 2025 - Present

- Reduced Prometheus metric cardinality by over **270,000 time series** in a **Java-based, Kafka-driven (event-driven) Scheduler microservice** by removing high-dimensionality labels (**client-id**, **org-id**) from request latency metrics, cutting monitoring infrastructure costs, improving dashboard query performance, and preventing metric storage from being overwhelmed at scale.
- Architected a **distributed, multi-tenant provisioning engine** using **Python, FastAPI, SQLAlchemy, Alembic,** and **Terraform on AWS** (EC2, S3) to automate isolated environment deployments across **3 global regions** (USA, Europe, Oceania), reducing onboarding deployment timeline from **weeks to under 2 hours** for **3k+ enterprise users**.
- Designed and shipped **SpotterCode**, a custom **MCP (Model Context Protocol) server** and **LLM-powered AI agent** system handling **200 concurrent requests** via an async, multi-worker and horizontally scalable architecture and caching across 3 dedicated agents (embed, docs, API), enabling **5k+ enterprise users** to embed BI websites via natural language, **increasing embed adoption by 20%**.
- Engineered enterprise **SSO invitation and authentication flows (OAuth/SAML-style identity federation)** in **Java** using **JAX-RS (Jersey) REST endpoints and Apache Shiro**, integrating with **Okta** and evaluating additional identity providers including **LinkedIn, GitHub, Discord, and Twitter**, resolved activation and identity-mismatch edge cases to maintain consistent user and invitation states.
- Improved **Sparkflow CSV upload latency by 67% in Java Callosum service (JAX-RS)**, reducing upload time from **30 seconds to 10 seconds** by eliminating a redundant database call through **BigQuery-aware request handling**.
- Delivered the **Sparkflow** frontend, including the **banner and onboarding checklist components** in the main **React/TypeScript** app along with **GraphQL server (Prism)** changes, guided tour flows, and **E2E test coverage**, supporting the product-led growth funnel for free-trial users.
- Migrated **4 Sparkflow and 2 Spotbuild REST APIs** onto the **multi-tenant microservice**, with **Nginx and GraphQL-server (Prism)** routing changes, a feature-flag redirect from the main **React frontend (Blink-V2)**, **Grafana** monitoring, **S3-backed template storage**, and a **pgdump-based database migration** adding a **tenant-id** field from existing clusters.
- Authored **system design documents** evaluating migration of **Spotbuild** from **GCP to Cloudflare** and consolidation onto **SpotterViz + SpotterCode**, and the **multi-tenant service architecture**, driving cross-functional architecture decisions.
- Developed **cross-platform integrations** for ThoughtSpot web plugins across **Google Slides, Sheets, Microsoft Excel, and PowerPoint** using **TypeScript and React**, enabling embedded analytics for **2k+ enterprise users**.
- Co-developed a **Salesforce LWC plugin** to embed ThoughtSpot dashboards directly within Salesforce CRM, reaching **300+ enterprise Salesforce admins**, a high-value segment at the intersection of two enterprise platforms.
- Developed **Java JAX-RS REST endpoints** for free-trial user creation and account reactivation, implementing **Apache Shiro token-based authentication** to securely manage user sessions and account lifecycle flows.
- Designed and prototyped **Spotbuild**, an **AI-powered prompt-to-BI system** that auto-generates Liveboard answers and worksheets, pioneering an approach later adopted by the product's native AI features.
- Shipped a pre-login **Spotter growth experiment** on the marketing site: a simulated embedded chart to drive free-trial conversion, a **mobile-responsive** layout, and **Mixpanel** funnel events (e.g. **SpotterLoadComplete**) across **Vercel** and **Apps Script** plugins.
- Built more robust **custom actions** support in the **Spotter (AI analyst) embed SDK**, used by **5k+ customers** to attach their own actions to AI-generated answers.
- Refactored the **invite flow (Invite V2)** and built the **SSO invite** frontend in **React/TypeScript**, with SSO sign-in buttons, a global error banner, and **E2E tests**, also built the sign-in flow for the **AgentSpot** freemium trial.
- Built an **LLM-powered account analysis agent** that reads a customer's feature requests, Slack threads, and bug reports, and suggests where to focus.
- Built a proof of concept for an **AI agent workflow inside Google Sheets** that combines **Spotter** answers with sheet context, to explore AI features for the Sheets plugin.
- Ran **scale tests** on **12k-column** data models and traced a **10-second** model render delay to client-side duplicate-name logic in the **React** frontend, plus failures in Liveboard drill-down and Spotter at that scale.
- Improved the **Microsoft and Google plugins** with search **debouncing**, error banners, timezone fixes, and scroll fixes in **Sheets**.
