pipeline {
    agent any

    stages {
        stage('Deploy to server') {
            steps {
                script {
                    def remoteUser = "ubuntu"
                    def remoteHost = "31.220.86.209"

                    sh """
                        ssh -i /var/lib/jenkins/.ssh/jenkins_dispatch_to_contabo \\
                            -o StrictHostKeyChecking=yes \\
                            -o UserKnownHostsFile=/var/lib/jenkins/.ssh/known_hosts \\
                            ${remoteUser}@${remoteHost} "life-plan"
                    """
                }
            }
        }
    }
}
