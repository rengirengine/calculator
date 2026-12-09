# Deployment

The container image can be run on the local machine with Docker Compose,
together with the dashboard, or on a Kubernetes cluster.

| Environment                                             | Command        | Requirements             |
| ------------------------------------------------------- | -------------- | ------------------------ |
| Docker Compose on the local machine, with the dashboard | `make stack`   | Docker                   |
| Kubernetes on the local machine                         | `make cluster` | Docker, kind and kubectl |

Run only one of `make stack`, `make cluster` and `make run` at a time,
because all three serve the calculator on port 8080.

## Docker Compose, with the dashboard

```bash
make stack
```

With [`compose.yaml`](../compose.yaml), Docker Compose builds the image and
starts four containers.

| Container    | Function                                                                                                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `calculator` | Runs the server, which listens on <http://localhost:8080> and writes one JSON line per request to standard output.                                                                              |
| `alloy`      | Reads the standard output of the `calculator` container from Docker and sends each line to Loki with the label `app="calculator"`, as configured in [`alloy/config.alloy`](alloy/config.alloy). |
| `loki`       | Stores the log lines.                                                                                                                                                                           |
| `grafana`    | Serves the dashboard on <http://localhost:3000> without a sign-in. At startup, it loads the data source and the dashboard from [`grafana/`](grafana).                                           |

The dashboard remains empty until the calculator has received requests. You
can create them by using the calculator in the browser or by running the
Elixir cross-check, which sends 240,000 requests to the container in about
one minute.

```bash
docker compose run --rm crosscheck
```

The next command stops the containers and deletes their volumes.

```bash
make stack-down
```

## Kubernetes on the local machine

```bash
make cluster
```

This target first creates a [kind](https://kind.sigs.k8s.io) cluster named
`calculator`, unless a cluster with this name already exists. Then it
builds the image as `calculator:local` and loads it into the cluster, so
that the cluster does not pull an image from a registry. After that, it
applies the Deployment and the Service in [`kubernetes/`](kubernetes) and
waits until both replicas are ready. Finally, it forwards
<http://localhost:8080> to the Service until you press Ctrl+C. To forward
the port again, run `make cluster` once more.

All `kubectl` commands of this target use the context `kind-calculator`.
Therefore, other clusters in your kubeconfig remain unchanged.

After the rollout, the cluster contained one Deployment with two pods and
one Service.

```text
$ kubectl --context kind-calculator get deployment,pods,service --selector app.kubernetes.io/name=calculator
NAME                         READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/calculator   2/2     2            2           12h

NAME                              READY   STATUS    RESTARTS   AGE
pod/calculator-5d97984df5-q4ztw   1/1     Running   0          27s
pod/calculator-5d97984df5-xtz9g   1/1     Running   0          28s

NAME                 TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE
service/calculator   ClusterIP   10.96.65.218   <none>        80/TCP    12h
```

The pods meet the Pod Security Standard "restricted." In a server-side dry
run that set the label `pod-security.kubernetes.io/enforce=restricted` on
their namespace, the API server did not return a warning.

The next command deletes the cluster.

```bash
make cluster-down
```

The Grafana dashboard is available only in the Compose setup. In a cluster,
the dashboard would require a separate log collector that sets the Loki
label `app="calculator"`, because the queries of the dashboard select log
lines by this label.

## What has been run

The commands were executed on macOS 27 (arm64) with Docker 29 in a
[colima](https://github.com/abiosoft/colima) virtual machine, Compose 5.8.1,
kind 0.33.0 and kubectl 1.37.3.

- `make image` built an image of 16.5 MB, whose process runs as the user
  with UID 65532.
- `make stack` started the four containers. Then
  `docker compose run --rm crosscheck` passed in about 60 seconds, after
  which all four panels of the dashboard displayed data.
- `make cluster` created a kind cluster with one node and Kubernetes
  1.37.0, on which the rollout finished with both replicas available. The
  Service was forwarded to local port 18080 instead of 8080, because port
  8080 was in use on the development machine.
- The 22 end-to-end test runs and the cross-check passed against both the
  container and the cluster.
