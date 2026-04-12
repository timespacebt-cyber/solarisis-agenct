import {
  Body,
  Container,
  Head,
  Html,
  Preview,
  Section,
  Text,
  Link,
} from "@react-email/components";
import * as React from "react";

interface FollowUpEmailProps {
  contactName: string;
  businessUrl: string;
  leadId: string;
  userId: string;
  origin: string;
  businessName: string;
}

export const FollowUp1Email = ({
  contactName = "Team",
  businessUrl = "your website",
  leadId = "demo",
  userId = "demo",
  origin = "https://solarsis-agency-app.netlify.app",
  businessName = "your business",
}: FollowUpEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>Quick follow-up regarding the conversion audit for {businessUrl}</Preview>
      <Body style={bodyStyle}>
        <Container style={containerStyle}>
          <Section style={contentStyle}>
            <Text style={paragraphStyle}>Hey {contactName},</Text>
            <Text style={paragraphStyle}>
              Just bubbling this up to the top of your inbox. I know things get busy, but I wanted to make sure you saw the custom AI audit I put together for {businessName}.
            </Text>
            <Text style={paragraphStyle}>
              We found a few specific bottlenecks on {businessUrl} that are likely costing you leads right now.
            </Text>
            
            <Section style={buttonContainerStyle}>
              <Link href={`${origin}/audit/${userId}/${leadId}`} style={buttonStyle}>
                View Your Custom Audit
              </Link>
            </Section>

            <Text style={paragraphStyle}>
              Let me know if you have a few minutes this week to chat about fixing these.
            </Text>
            <Text style={paragraphStyle}>
              Best,<br />
              The Solarsis Team
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
};

const bodyStyle = {
  backgroundColor: "#f6f9fc",
  fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const containerStyle = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "20px 0 48px",
  marginBottom: "64px",
};

const contentStyle = {
  padding: "0 48px",
};

const paragraphStyle = {
  fontSize: "16px",
  lineHeight: "26px",
  color: "#3c4149",
};

const buttonContainerStyle = {
  textAlign: "center" as const,
  margin: "32px 0",
};

const buttonStyle = {
  backgroundColor: "#000000",
  borderRadius: "6px",
  color: "#fff",
  fontSize: "16px",
  textDecoration: "none",
  textAlign: "center" as const,
  display: "inline-block",
  padding: "14px 24px",
  fontWeight: "bold",
};
