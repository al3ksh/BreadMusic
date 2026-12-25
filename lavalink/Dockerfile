FROM eclipse-temurin:25-jre

WORKDIR /opt/Lavalink

RUN apt-get update \
	&& apt-get install -y --no-install-recommends wget ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

ARG LAVALINK_VERSION=4.2.2
ARG LAVASRC_VERSION=4.8.3
# Change these together with the versions. A download that does not match stops the build.
ARG LAVALINK_SHA256=8cb801e591072c3689fafd71ccf571a95a4ead3cc35dfc045e157d763d89119a
ARG LAVASRC_SHA256=4ec389bdae64fd381ee62fcdb902e15d9402823b1ad0b982bd5633619a07c1b3
RUN wget -q https://github.com/lavalink-devs/Lavalink/releases/download/${LAVALINK_VERSION}/Lavalink.jar -O Lavalink.jar \
	&& mkdir -p plugins \
	&& wget -q https://github.com/topi314/LavaSrc/releases/download/${LAVASRC_VERSION}/lavasrc-plugin-${LAVASRC_VERSION}.jar -O plugins/lavasrc-plugin-${LAVASRC_VERSION}.jar \
	&& echo "${LAVALINK_SHA256}  Lavalink.jar" | sha256sum -c - \
	&& echo "${LAVASRC_SHA256}  plugins/lavasrc-plugin-${LAVASRC_VERSION}.jar" | sha256sum -c -

COPY application.example.yml application.yml

EXPOSE 2333

CMD ["java", "-jar", "Lavalink.jar"]
