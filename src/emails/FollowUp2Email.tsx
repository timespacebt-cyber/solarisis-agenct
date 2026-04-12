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

export const FollowUp2Email = ({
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
      <Preview>Final check regarding {businessUrl}</Preview>
      <Body style={bodyStyle}>
        <Container style={containerStyle}>
          <Section style={contentStyle}>
            <Text style={paragraphStyle}>Hey {contactName},</Text>
            <Text style={paragraphStyle}>
              I'm guessing fixing the conversion leaks on {businessUrl} isn't a priority right now, or you're just swamped.
            </Text>
            <Text style={paragraphStyle}>
              Either way, I won't keep bugging you. I'll leave the link to your custom audit active for a few more days in case you want to review the bottlenecks we found.
            </Text>
            
            <Section style={buttonContainerStyle}>
              <Link href={`${origin}/audit/${userId}/${leadId}`} style={buttonStyle}>
                View Your Custom Audit
              </Link>
            </Section>

            <Text style={paragraphStyle}>
              If things change and you want to plug those leaks and capture more revenue, just reply to this email.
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
