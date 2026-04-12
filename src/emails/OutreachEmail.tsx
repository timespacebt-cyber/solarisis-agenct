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

interface Leak {
  title: string;
  fix: string;
}

interface OutreachEmailProps {
  contactName: string;
  businessUrl: string;
  industry: string;
  leaks: Leak[];
  leadId: string;
  userId: string;
  origin: string;
  businessName: string;
  estimatedLostRevenue?: number;
}

export const OutreachEmail = ({
  contactName = "Team",
  businessUrl = "your website",
  industry = "industry",
  leaks = [],
  leadId = "demo",
  userId = "demo",
  origin = "https://solarsis-agency-app.netlify.app",
  businessName = "your business",
  estimatedLostRevenue,
}: OutreachEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>Critical conversion leaks found on {businessUrl}</Preview>
      <Body style={bodyStyle}>
        <Container style={containerStyle}>
          <Section style={headerStyle}>
            <Text style={logoStyle}>SOLARSIS</Text>
          </Section>
          
          <Section style={contentStyle}>
            <Text style={paragraphStyle}>Hi {contactName},</Text>
            
            <Text style={paragraphStyle}>
              My name is <strong style={strongStyle}>Spark</strong>, Lead Systems Architect at Solarsis. Our AI engine just finished a technical sweep of <span style={highlightStyle}>{businessUrl}</span>.
            </Text>
            
            <Text style={paragraphStyle}>
              To be blunt: Your current digital storefront has <span style={{ color: "#ff4d4d" }}>critical conversion leaks</span> that are likely causing potential {industry} leads to bounce within the first 3 seconds.
              {estimatedLostRevenue && (
                <span> Based on our analysis of your industry and traffic, we estimate this is costing you around <strong style={{ color: "#ff4d4d" }}>${estimatedLostRevenue.toLocaleString()}/mo</strong> in lost revenue.</span>
              )}
            </Text>

            {leaks.map((leak, index) => (
              <Section key={index} style={auditCardStyle}>
                <Text style={leakTagStyle}>Critical Leak #{index + 1}</Text>
                <Text style={highlightStyle}>{leak.title}</Text>
                <Text style={fixTagStyle}>The Solarsis Fix</Text>
                <Text style={{ margin: 0 }}>{leak.fix}</Text>
              </Section>
            ))}

            <Text style={paragraphStyle}>
              I’ve already built a <strong style={strongStyle}>vibe-coded demo</strong> showing how we can patch these leaks and integrate an AI receptionist to capture leads 24/7. It looks like a premium upgrade compared to what you have now.
            </Text>
            
            <Link href={`${origin}/audit/${userId}/${leadId}`} target="_blank" style={ctaButtonStyle}>
              View Your Custom Demo
            </Link>
            
            <Text style={{ marginTop: "30px", marginBottom: 0, lineHeight: "1.6" }}>
              Best,<br />
              <strong style={strongStyle}>Spark</strong><br />
              Founder & Lead Architect | Solarsis
            </Text>
          </Section>
          
          <Section style={footerStyle}>
            <Text style={{ margin: 0 }}>
              Sent from Solarsis HQ. Built with AI. Precision engineered for {businessName}.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
};

const bodyStyle = {
  fontFamily: "'Inter', sans-serif",
  backgroundColor: "#050505",
  color: "#ffffff",
  margin: 0,
  padding: 0,
};

const containerStyle = {
  maxWidth: "600px",
  margin: "20px auto",
  backgroundColor: "#0a0a0a",
  border: "1px solid #1a1a1a",
  borderRadius: "12px",
  overflow: "hidden",
};

const headerStyle = {
  padding: "40px 30px",
  textAlign: "left" as const,
  borderBottom: "1px solid #1a1a1a",
};

const logoStyle = {
  color: "#ffffff",
  fontWeight: 800,
  fontSize: "24px",
  letterSpacing: "-1px",
  margin: 0,
};

const contentStyle = {
  padding: "30px",
  lineHeight: "1.6",
  color: "#b0b0b0",
};

const paragraphStyle = {
  margin: "0 0 16px",
  lineHeight: "1.6",
};

const strongStyle = {
  color: "#ffffff",
  fontWeight: 600,
};

const highlightStyle = {
  color: "#ffffff",
  fontWeight: 600,
  margin: 0,
};

const auditCardStyle = {
  backgroundColor: "rgba(255, 255, 255, 0.03)",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  borderRadius: "8px",
  padding: "20px",
  margin: "20px 0",
};

const leakTagStyle = {
  color: "#ff4d4d",
  fontSize: "12px",
  fontWeight: "bold",
  textTransform: "uppercase" as const,
  margin: "0 0 5px",
};

const fixTagStyle = {
  color: "#00ff88",
  fontSize: "12px",
  fontWeight: "bold",
  textTransform: "uppercase" as const,
  margin: "10px 0 0",
  display: "block",
};

const ctaButtonStyle = {
  display: "inline-block",
  backgroundColor: "#ffffff",
  color: "#000000",
  padding: "14px 28px",
  borderRadius: "6px",
  textDecoration: "none",
  fontWeight: "bold",
  marginTop: "20px",
};

const footerStyle = {
  padding: "20px 30px",
  backgroundColor: "#070707",
  fontSize: "12px",
  color: "#666",
};
