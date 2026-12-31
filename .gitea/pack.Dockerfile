# Builds the package of a release and hands back its npm archive, nothing else. The job of
# publish-lab.yaml holds the registry token, so the code of dependencies runs here, inside BuildKit,
# which has no secret of the job. Build context: the root of the repository. By hand:
#
#   docker buildx build --file .gitea/pack.Dockerfile \
#     --secret id=labca,src=/etc/ssl/certs/ca-certificates.crt \
#     --output type=local,dest=<directory for the archives> .
#
# The same Node major as the job image, which checks the pull request.
ARG NODE_IMAGE=zot.lab.local/docker/library/node:26.15.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214

FROM ${NODE_IMAGE} AS pack
RUN install -d -o node -g node /repo /archives

USER node
WORKDIR /repo
COPY --chown=node:node . .
RUN --mount=type=cache,id=tool-ui-npm-cache,sharing=locked,target=/var/cache/npm,uid=1000,gid=1000 \
    --mount=type=secret,id=labca,target=/tmp/lab-ca.crt,uid=1000,required=true \
    npm_config_cache=/var/cache/npm \
    NODE_EXTRA_CA_CERTS=/tmp/lab-ca.crt \
    npm ci --ignore-scripts --no-audit --no-fund
RUN npm run build
RUN bash .gitea/scripts/pack.sh /archives

FROM scratch
COPY --from=pack /archives/ /
